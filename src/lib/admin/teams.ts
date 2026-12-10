/**
 * @file src/lib/admin/teams.ts
 * @description Server-side admin logic for projects, teams and team membership.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import "server-only";
import { and, asc, count, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { isUniqueViolation } from "@/db/errors";
import { user, type UserRole, type UserStatus } from "@/db/auth/schema";
import { activityEvent, alertRule, project, team, teamMember, toolConnection } from "@/db/engagement/schema";
import { record } from "@/lib/auth/audit";
import { HttpError } from "@/lib/auth/http";
import type { SessionInfo } from "@/lib/auth/session";
import { disconnectTool } from "@/lib/s3/connections";

export const MAX_NAME_LENGTH = 100;
export const nameInput = z.string().trim().min(1).max(MAX_NAME_LENGTH);

/** Roles that can be put in a team. Admins see everything anyway. */
export const TEAM_ROLES = ["student", "supervisor"] as const satisfies readonly UserRole[];
type TeamRole = (typeof TEAM_ROLES)[number];
const isTeamRole = (role: UserRole): role is TeamRole => (TEAM_ROLES as readonly string[]).includes(role);

export interface TeamAdminMember {
  userId: string;
  displayName: string;
  email: string;
  /** null when the account no longer exists (erased). */
  role: UserRole | null;
  status: UserStatus | null;
}

export interface TeamAdminTeam {
  id: number;
  name: string;
  members: TeamAdminMember[];
  /** Tool connections or activity recorded for this team: it can't be deleted. */
  hasHistory: boolean;
}

export interface TeamAdminProject {
  id: number;
  name: string;
  teams: TeamAdminTeam[];
}

export interface TeamAdminCandidate {
  userId: string;
  displayName: string;
  email: string;
  role: TeamRole;
  /** Teams the user is in already. */
  teamIds: number[];
}

export interface TeamAdminData {
  projects: TeamAdminProject[];
  /** Active students and supervisors who can be added to teams. */
  candidates: TeamAdminCandidate[];
}

/** Everything /admin/teams shows: projects -> teams -> members, plus who can be added. */
export async function getTeamAdminData(): Promise<TeamAdminData> {
  const engagement = db("engagement");
  const [projects, teams, members, connections, activity] = await Promise.all([
    engagement.select().from(project).orderBy(asc(project.name), asc(project.id)),
    engagement.select().from(team).orderBy(asc(team.name), asc(team.id)),
    engagement.select({ teamId: teamMember.teamId, userId: teamMember.userId }).from(teamMember),
    engagement.select({ teamId: toolConnection.teamId, n: count() }).from(toolConnection).groupBy(toolConnection.teamId),
    engagement.select({ teamId: activityEvent.teamId, n: count() }).from(activityEvent).groupBy(activityEvent.teamId),
  ]);

  const users = await db("auth")
    .select({
      id: user.id,
      displayName: user.displayName,
      email: user.email,
      role: user.role,
      status: user.status,
      erasedAt: user.erasedAt,
      deletionDueAt: user.deletionDueAt,
    })
    .from(user)
    .where(
      members.length
        ? or(inArray(user.role, [...TEAM_ROLES]), inArray(user.id, [...new Set(members.map((m) => m.userId))]))
        : inArray(user.role, [...TEAM_ROLES]),
    )
    .orderBy(asc(user.displayName), asc(user.id));
  const byId = new Map(users.map((u) => [u.id, u]));

  const withHistory = new Set([...connections, ...activity].filter((r) => r.n > 0).map((r) => r.teamId));
  const teamsOf = new Map<string, number[]>();
  for (const m of members) teamsOf.set(m.userId, [...(teamsOf.get(m.userId) ?? []), m.teamId]);

  const memberRows = (teamId: number): TeamAdminMember[] =>
    members
      .filter((m) => m.teamId === teamId)
      .map((m) => {
        const u = byId.get(m.userId);
        const gone = !u || u.erasedAt !== null;
        return {
          userId: m.userId,
          displayName: gone ? "Deleted account" : u.displayName,
          email: gone ? "" : u.email,
          role: gone ? null : u.role,
          status: gone ? null : u.status,
        };
      })
      // Supervisors first, then by name.
      .sort((a, b) => Number(b.role === "supervisor") - Number(a.role === "supervisor") || a.displayName.localeCompare(b.displayName));

  return {
    projects: projects.map((p) => ({
      id: p.id,
      name: p.name,
      teams: teams
        .filter((t) => t.projectId === p.id)
        .map((t) => ({ id: t.id, name: t.name, members: memberRows(t.id), hasHistory: withHistory.has(t.id) })),
    })),
    candidates: users
      .filter((u) => isTeamRole(u.role) && u.erasedAt === null && u.deletionDueAt === null && u.status !== "disabled")
      .map((u) => ({
        userId: u.id,
        displayName: u.displayName,
        email: u.email,
        role: u.role as TeamRole,
        teamIds: teamsOf.get(u.id) ?? [],
      })),
  };
}

/** A new project, with the default alert rule so supervisor dashboards have thresholds from the start. */
export async function createProject(actor: SessionInfo, rawName: string): Promise<{ id: number }> {
  const name = nameInput.parse(rawName);
  const created = await db("engagement").transaction(async (tx) => {
    const [clash] = await tx.select({ id: project.id }).from(project).where(sql`lower(${project.name}) = lower(${name})`);
    if (clash) throw new HttpError(409, "name_taken", `A project called "${name}" already exists.`);
    const [row] = await tx.insert(project).values({ name }).returning({ id: project.id });
    await tx.insert(alertRule).values({ projectId: row.id });
    return row;
  });
  await record({ action: "PROJECT_CREATED", targetType: "project", targetId: `${created.id} ${name}`, outcome: "success" }, actor);
  return created;
}

export async function createTeam(actor: SessionInfo, projectId: number, rawName: string): Promise<{ id: number }> {
  const name = nameInput.parse(rawName);
  const [parent] = await db("engagement").select({ id: project.id }).from(project).where(eq(project.id, projectId));
  if (!parent) throw new HttpError(404, "not_found", "That project no longer exists.");
  let created: { id: number };
  try {
    [created] = await db("engagement").insert(team).values({ projectId, name }).returning({ id: team.id });
  } catch (err) {
    // team.name is unique across all projects.
    if (isUniqueViolation(err)) throw new HttpError(409, "name_taken", `A team called "${name}" already exists.`);
    throw err;
  }
  await record({ action: "TEAM_CREATED", targetType: "team", targetId: `${created.id} ${name}`, outcome: "success" }, actor);
  return created;
}

async function findTeam(teamId: number) {
  const [row] = await db("engagement").select().from(team).where(eq(team.id, teamId));
  if (!row) throw new HttpError(404, "not_found", "That team no longer exists.");
  return row;
}

export async function addTeamMember(actor: SessionInfo, teamId: number, userId: string): Promise<void> {
  const target = await findTeam(teamId);
  const [account] = await db("auth")
    .select({ id: user.id, displayName: user.displayName, role: user.role, status: user.status, deletionDueAt: user.deletionDueAt })
    .from(user)
    .where(and(eq(user.id, userId), isNull(user.erasedAt)));
  if (!account) throw new HttpError(404, "not_found", "That user no longer exists.");
  if (!isTeamRole(account.role)) throw new HttpError(400, "invalid_role", "Only students and supervisors can be in a team.");
  if (account.status === "disabled" || account.deletionDueAt) {
    throw new HttpError(409, "inactive_user", `${account.displayName}'s account is disabled or waiting to be deleted.`);
  }

  const current = await db("engagement")
    .select({ teamId: teamMember.teamId, teamName: team.name, projectId: team.projectId })
    .from(teamMember)
    .innerJoin(team, eq(teamMember.teamId, team.id))
    .where(eq(teamMember.userId, userId));
  if (current.some((c) => c.teamId === teamId)) {
    throw new HttpError(409, "already_member", `${account.displayName} is already in ${target.name}.`);
  }
  const sameProject = current.find((c) => c.projectId === target.projectId);
  if (account.role === "student" && sameProject) {
    throw new HttpError(
      409,
      "student_has_team",
      `${account.displayName} is already in ${sameProject.teamName} in this project. A student can only be in one team per project: remove them from it first.`,
    );
  }

  await db("engagement").insert(teamMember).values({ teamId, userId });
  await record({ action: "TEAM_MEMBER_ADDED", targetType: "team", targetId: `${teamId} ${userId} ${account.role}`, outcome: "success" }, actor);
}

export async function removeTeamMember(actor: SessionInfo, teamId: number, userId: string): Promise<{ toolsDisconnected: number }> {
  await findTeam(teamId);
  const removed = await db("engagement")
    .delete(teamMember)
    .where(and(eq(teamMember.teamId, teamId), eq(teamMember.userId, userId)))
    .returning({ id: teamMember.id });
  if (removed.length === 0) throw new HttpError(404, "not_member", "That person is not in this team.");

  const live = await db("engagement")
    .select({ provider: toolConnection.provider })
    .from(toolConnection)
    .where(
      and(eq(toolConnection.userId, userId), eq(toolConnection.teamId, teamId), inArray(toolConnection.status, ["connected", "error"])),
    );
  for (const { provider } of live) {
    await disconnectTool(userId, provider, { actor, deleteActivity: false });
  }

  await record({ action: "TEAM_MEMBER_REMOVED", targetType: "team", targetId: `${teamId} ${userId}`, outcome: "success" }, actor);
  return { toolsDisconnected: live.length };
}

export async function deleteTeam(actor: SessionInfo, teamId: number): Promise<void> {
  const target = await findTeam(teamId);
  const engagement = db("engagement");
  const [[{ members }], [{ connections }], [{ events }]] = await Promise.all([
    engagement.select({ members: count() }).from(teamMember).where(eq(teamMember.teamId, teamId)),
    engagement.select({ connections: count() }).from(toolConnection).where(eq(toolConnection.teamId, teamId)),
    engagement.select({ events: count() }).from(activityEvent).where(eq(activityEvent.teamId, teamId)),
  ]);
  if (members > 0) throw new HttpError(409, "team_not_empty", `Remove everyone from ${target.name} before deleting it.`);
  if (connections > 0 || events > 0) {
    throw new HttpError(409, "team_has_history", `${target.name} has tool connections or activity history, so it can't be deleted.`);
  }
  await engagement.delete(team).where(eq(team.id, teamId));
  await record({ action: "TEAM_DELETED", targetType: "team", targetId: `${teamId} ${target.name}`, outcome: "success" }, actor);
}
