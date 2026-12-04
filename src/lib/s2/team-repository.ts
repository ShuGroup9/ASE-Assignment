import "server-only";
import { db } from "@/db/client";
import { project, team, teamMember } from "@/db/engagement/schema";
import { user } from "@/db/auth/schema";
import { and, eq, inArray } from "drizzle-orm";

export async function getSupervisorTeams(supervisorId: string) {
  return db("engagement")
    .select({
      teamId: team.id,
      teamName: team.name,
      projectId: team.projectId,
      projectName: project.name,
    })
    .from(teamMember)
    .innerJoin(team, eq(teamMember.teamId, team.id))
    .innerJoin(project, eq(team.projectId, project.id))
    .where(eq(teamMember.userId, supervisorId));
}

export async function getTeamStudents(teamId: number) {
  const members = await db("engagement")
    .select({
      userId: teamMember.userId,
    })
    .from(teamMember)
    .where(eq(teamMember.teamId, teamId));

  const userIds = members.map((member) => member.userId);

  if (userIds.length === 0) {
    return [];
  }

  return db("auth")
    .select({
      studentId: user.id,
      studentName: user.displayName,
    })
    .from(user)
    .where(
      and(
        inArray(user.id, userIds),
        eq(user.role, "student")
      )
    );
}

export async function getTeamById(teamId: number) {
  const [result] = await db("engagement")
    .select()
    .from(team)
    .where(eq(team.id, teamId));

  return result;
}