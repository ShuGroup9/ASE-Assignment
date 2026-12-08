import "server-only";

import { and, eq, inArray, sql } from "drizzle-orm";
import type { CommentUser } from "@/components/s4/types";
import { user } from "@/db/auth/schema";
import { db } from "@/db/client";
import { project, team, teamDiscussion, teamMember } from "@/db/engagement/schema";

const lastCommentAt = sql<string | null>`
  (select max(greatest(comment->>'createdAt', comment->>'editedAt'))
   from jsonb_array_elements(${teamDiscussion.comments}) as comment
   where coalesce(comment->>'deleted', 'false') = 'false')
`;

function studentTeams(studentId: string, teamId?: number) {
  return db("engagement")
    .selectDistinct({
      id: team.id,
      name: team.name,
      projectId: project.id,
      projectName: project.name,
      lastCommentAt,
    })
    .from(teamMember)
    .innerJoin(team, eq(team.id, teamMember.teamId))
    .innerJoin(project, eq(project.id, team.projectId))
    .leftJoin(teamDiscussion, eq(teamDiscussion.teamId, team.id))
    .where(and(eq(teamMember.userId, studentId), teamId === undefined ? undefined : eq(team.id, teamId)));
}

export async function findStudentTeam(studentId: string, teamId: number) {
  const results = await studentTeams(studentId, teamId).limit(1);
  return results.at(0);
}

export async function listStudentTeams(studentId: string) {
  const teams = await studentTeams(studentId).orderBy(project.name, team.name, team.id);
  if (teams.length === 0) return [];

  const memberships = await db("engagement")
    .selectDistinct({ teamId: teamMember.teamId, userId: teamMember.userId })
    .from(teamMember)
    .where(inArray(teamMember.teamId, teams.map(({ id }) => id)));
  const memberIds = [...new Set(memberships.map(({ userId }) => userId))];
  const users = memberIds.length === 0 ? [] : await db("auth")
    .select({ id: user.id, displayName: user.displayName, role: user.role })
    .from(user)
    .where(inArray(user.id, memberIds));
  const usersById = new Map(users.map((member) => [member.id, member]));
  const membersByTeam = new Map<number, CommentUser[]>();

  for (const { teamId, userId } of memberships) {
    const member = usersById.get(userId);
    if (!member) continue;
    const members = membersByTeam.get(teamId) ?? [];
    members.push(member);
    membersByTeam.set(teamId, members);
  }

  return teams.map((team) => ({
    ...team,
    members: (membersByTeam.get(team.id) ?? []).sort((a, b) => a.displayName.localeCompare(b.displayName)),
  }));
}
