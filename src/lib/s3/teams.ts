/**
 * @file src/lib/s3/teams.ts
 * @description Team lookups S3 needs: the student's team, and whether a supervisor may see a student.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import "server-only";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { user, type UserRole } from "@/db/auth/schema";
import { project, team, teamMember } from "@/db/engagement/schema";

export interface StudentTeam {
  teamId: number;
  teamName: string;
  projectId: number;
  projectName: string;
}

/** The student's team (the first, if they are somehow in several); null if they have none yet. */
export async function getStudentTeam(userId: string): Promise<StudentTeam | null> {
  const [row] = await db("engagement")
    .select({ teamId: team.id, teamName: team.name, projectId: project.id, projectName: project.name })
    .from(teamMember)
    .innerJoin(team, eq(teamMember.teamId, team.id))
    .innerJoin(project, eq(team.projectId, project.id))
    .where(eq(teamMember.userId, userId))
    .orderBy(team.id)
    .limit(1);
  return row ?? null;
}

/** Admins see everyone; a supervisor sees students in a team they belong to; students only themselves. */
export async function canViewStudent(viewer: { userId: string; role: UserRole }, studentId: string): Promise<boolean> {
  if (viewer.role === "admin") return true;
  if (viewer.role === "student") return viewer.userId === studentId;
  const rows = await db("engagement")
    .select({ teamId: teamMember.teamId, userId: teamMember.userId })
    .from(teamMember)
    .where(inArray(teamMember.userId, [viewer.userId, studentId]));
  const supervisorTeams = new Set(rows.filter((r) => r.userId === viewer.userId).map((r) => r.teamId));
  return rows.some((r) => r.userId === studentId && supervisorTeams.has(r.teamId));
}

/** Display name of a student, or null if the id isn't a student. */
export async function getStudent(studentId: string): Promise<{ id: string; displayName: string } | null> {
  const [row] = await db("auth")
    .select({ id: user.id, displayName: user.displayName })
    .from(user)
    .where(and(eq(user.id, studentId), eq(user.role, "student")));
  return row ?? null;
}
