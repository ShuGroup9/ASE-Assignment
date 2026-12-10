/**
 * @file tests/integration/admin/teams.test.ts
 * @description Admin team management against PostgreSQL.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { and, eq } from "drizzle-orm";
import { auditEvent, user, type UserRole } from "@/db/auth/schema";
import { activityEvent, alertRule, project, team, teamMember, toolConnection } from "@/db/engagement/schema";
import { db } from "@/db/client";
import type { SessionInfo } from "@/lib/auth/session";
import { setToolClientFactory } from "@/lib/s3/clients";
import { createFakeClient } from "@/lib/s3/clients/fake";
import { addTeamMember, createProject, createTeam, deleteTeam, getTeamAdminData, removeTeamMember } from "@/lib/admin/teams";
import { useTestDatabase } from "../../helpers/db";

vi.mock("@/db/client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/db/client")>()), db: vi.fn() }));

const ARGON2_HASH = "$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHQ$aGFzaGhhc2hoYXNoaGFzaA";
const ADMIN = "00000000-0000-4000-8000-000000000900";
const STUDENT = "00000000-0000-4000-8000-000000000001";
const OTHER_STUDENT = "00000000-0000-4000-8000-000000000002";
const DISABLED_STUDENT = "00000000-0000-4000-8000-000000000003";
const SUPERVISOR = "00000000-0000-4000-8000-000000000101";
const admin: SessionInfo = { userId: ADMIN, role: "admin", displayName: "Admin", idleExpiresAt: new Date(), csrfToken: "x" };

describe("admin team management", () => {
  const engagement = useTestDatabase("engagement");
  const auth = useTestDatabase("auth");

  beforeEach(async () => {
    vi.mocked(db).mockImplementation(((name: string) => (name === "auth" ? auth.db : engagement.db)) as typeof db);
    setToolClientFactory((provider) => createFakeClient(provider));
    const people: [string, UserRole, "active" | "disabled"][] = [
      [ADMIN, "admin", "active"],
      [STUDENT, "student", "active"],
      [OTHER_STUDENT, "student", "active"],
      [DISABLED_STUDENT, "student", "disabled"],
      [SUPERVISOR, "supervisor", "active"],
    ];
    await auth.db.insert(user).values(
      people.map(([id, role, status]) => ({ id, email: `${id}@example.ac.uk`, displayName: `${role} ${id.slice(-3)}`, role, status, passwordHash: ARGON2_HASH })),
    );
  });

  afterEach(() => setToolClientFactory(undefined));

  const actions = async () => (await auth.db.select({ action: auditEvent.action }).from(auditEvent)).map((r) => r.action);

  async function projectWithTeams(...names: string[]) {
    const { id: projectId } = await createProject(admin, "Group Project");
    const teamIds: number[] = [];
    for (const name of names) teamIds.push((await createTeam(admin, projectId, name)).id);
    return { projectId, teamIds };
  }

  describe("projects and teams", () => {
    it("gives a new project the default alert rule", async () => {
      const { id } = await createProject(admin, "  Group Project  ");
      const [created] = await engagement.db.select().from(project).where(eq(project.id, id));
      expect(created.name).toBe("Group Project");
      const rules = await engagement.db.select().from(alertRule).where(eq(alertRule.projectId, id));
      expect(rules).toEqual([expect.objectContaining({ metric: "commits", redThreshold: 10, greenThreshold: 20, timeWindowDays: 7 })]);
      expect(await actions()).toContain("PROJECT_CREATED");
    });

    it("refuses duplicate project and team names", async () => {
      const { projectId } = await projectWithTeams("Team 1");
      await expect(createProject(admin, "group project")).rejects.toMatchObject({ status: 409, code: "name_taken" });
      await expect(createTeam(admin, projectId, "Team 1")).rejects.toMatchObject({ status: 409, code: "name_taken" });
      await expect(createTeam(admin, 999_999, "Team 2")).rejects.toMatchObject({ status: 404 });
      await expect(createProject(admin, "   ")).rejects.toThrow();
    });
  });

  describe("membership", () => {
    it("keeps a student in one team per project, but lets a supervisor be in several", async () => {
      const { teamIds: [t1, t2] } = await projectWithTeams("Team 1", "Team 2");
      const { id: otherProject } = await createProject(admin, "Other Project");
      const { id: t3 } = await createTeam(admin, otherProject, "Team 3");

      await addTeamMember(admin, t1, STUDENT);
      await expect(addTeamMember(admin, t1, STUDENT)).rejects.toMatchObject({ status: 409, code: "already_member" });
      await expect(addTeamMember(admin, t2, STUDENT)).rejects.toMatchObject({ status: 409, code: "student_has_team" });
      // A team in a different project is fine.
      await addTeamMember(admin, t3, STUDENT);
      expect(await engagement.db.select().from(teamMember).where(eq(teamMember.userId, STUDENT))).toHaveLength(2);

      await addTeamMember(admin, t1, SUPERVISOR);
      await addTeamMember(admin, t2, SUPERVISOR);
      expect(await engagement.db.select().from(teamMember).where(eq(teamMember.userId, SUPERVISOR))).toHaveLength(2);
      expect(await actions()).toContain("TEAM_MEMBER_ADDED");
    });

    it("only accepts active students and supervisors", async () => {
      const { teamIds: [t1] } = await projectWithTeams("Team 1");
      await expect(addTeamMember(admin, t1, ADMIN)).rejects.toMatchObject({ status: 400, code: "invalid_role" });
      await expect(addTeamMember(admin, t1, DISABLED_STUDENT)).rejects.toMatchObject({ status: 409, code: "inactive_user" });
      await expect(addTeamMember(admin, t1, "00000000-0000-4000-8000-00000000ffff")).rejects.toMatchObject({ status: 404 });
      await expect(addTeamMember(admin, 999_999, STUDENT)).rejects.toMatchObject({ status: 404 });
    });

    it("disconnects a removed student's tools for that team and keeps their activity", async () => {
      const { projectId, teamIds: [t1, t2] } = await projectWithTeams("Team 1", "Team 2");
      await addTeamMember(admin, t1, STUDENT);
      await engagement.db.insert(toolConnection).values({ userId: STUDENT, teamId: t1, provider: "github", status: "connected" });
      await engagement.db.insert(activityEvent).values({
        studentId: STUDENT,
        teamId: t1,
        projectId,
        source: "github",
        type: "commit",
        externalId: "abc123",
        title: "First commit",
        occurredAt: new Date(),
      });

      await expect(removeTeamMember(admin, t1, STUDENT)).resolves.toEqual({ toolsDisconnected: 1 });
      const [connection] = await engagement.db.select().from(toolConnection).where(eq(toolConnection.userId, STUDENT));
      expect(connection.status).toBe("disconnected");
      expect(await engagement.db.select().from(activityEvent).where(eq(activityEvent.studentId, STUDENT))).toHaveLength(1);

      // Now free to join another team.
      await addTeamMember(admin, t2, STUDENT);
      expect(await actions()).toEqual(expect.arrayContaining(["TEAM_MEMBER_REMOVED", "TOOL_DISCONNECT"]));
      await expect(removeTeamMember(admin, t1, STUDENT)).rejects.toMatchObject({ status: 404, code: "not_member" });
    });
  });

  describe("deleting a team", () => {
    it("only deletes an empty team without tool history", async () => {
      const { projectId, teamIds: [t1, t2] } = await projectWithTeams("Team 1", "Team 2");
      await addTeamMember(admin, t1, OTHER_STUDENT);
      await expect(deleteTeam(admin, t1)).rejects.toMatchObject({ status: 409, code: "team_not_empty" });

      await removeTeamMember(admin, t1, OTHER_STUDENT);
      await engagement.db.insert(activityEvent).values({
        studentId: OTHER_STUDENT,
        teamId: t1,
        projectId,
        source: "trello",
        type: "card_created",
        externalId: "card-1",
        title: "Card",
        occurredAt: new Date(),
      });
      await expect(deleteTeam(admin, t1)).rejects.toMatchObject({ status: 409, code: "team_has_history" });

      await deleteTeam(admin, t2);
      expect(await engagement.db.select().from(team).where(and(eq(team.id, t2)))).toHaveLength(0);
      expect(await actions()).toContain("TEAM_DELETED");
    });
  });

  it("lists projects, teams, members and who can still be added", async () => {
    const { teamIds: [t1] } = await projectWithTeams("Team 1", "Team 2");
    await addTeamMember(admin, t1, STUDENT);
    await addTeamMember(admin, t1, SUPERVISOR);

    const data = await getTeamAdminData();
    expect(data.projects).toHaveLength(1);
    const [team1, team2] = data.projects[0].teams;
    expect(team1.name).toBe("Team 1");
    expect(team1.members.map((m) => m.userId)).toEqual([SUPERVISOR, STUDENT]);
    expect(team2.members).toEqual([]);
    expect(team2.hasHistory).toBe(false);
    expect(data.candidates.map((c) => c.userId).sort()).toEqual([OTHER_STUDENT, STUDENT, SUPERVISOR].sort());
    expect(data.candidates.find((c) => c.userId === STUDENT)?.teamIds).toEqual([t1]);
    expect(data.candidates.find((c) => c.userId === OTHER_STUDENT)?.teamIds).toEqual([]);
  });
});
