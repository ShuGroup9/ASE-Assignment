import "server-only";
import { db } from "@/db/client";
import { demoActivity } from "@/db/engagement/schema";
import { and, eq, inArray } from "drizzle-orm";
import { getTeamStudents, getTeamById } from "@/lib/s2/team-repository";

export async function getTeamActivity(
  projectId: number,
  teamId: number,
  timeWindowDays: number = 7,
  { allowIncomplete = false }: { allowIncomplete?: boolean } = {},
) {
  const selectedTeam = await getTeamById(teamId);

  if (!selectedTeam || selectedTeam.projectId !== projectId) {
    throw new Error("Invalid team for the selected project");
  }

  const students = await getTeamStudents(teamId);

  const studentIds = students.map((student) => student.studentId);

  if (studentIds.length === 0) {
    return [];
  }

  const activity = await db("engagement")
    .select()
    .from(demoActivity)
    .where(
      and(
        eq(demoActivity.projectId, projectId),
        eq(demoActivity.timeWindowDays, timeWindowDays),
        inArray(demoActivity.studentId, studentIds)
      )
    );
    if (!allowIncomplete && activity.length !== studentIds.length) {
      throw new Error(
        `Incomplete activity data for the selected ${timeWindowDays}-day window`
      );
    }

  return activity.map((record) => ({
    studentId: record.studentId,
    studentName: students.find(
      (student) => student.studentId === record.studentId
    )!.studentName,
    projectId: record.projectId,
    commits: record.commits,
    pullRequests: record.pullRequests,
    trelloCards: record.trelloCards,
  }));
}