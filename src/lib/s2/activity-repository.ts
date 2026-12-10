import "server-only";
import { db } from "@/db/client";
import { demoActivity, toolConnection} from "@/db/engagement/schema";
import { and, eq, inArray } from "drizzle-orm";
import { getTeamStudents, getTeamById } from "@/lib/s2/team-repository";
import { getEnv } from "@/lib/env";
import { getActivitySummary } from "@/lib/s3/activity";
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

if (!getEnv().S3_FAKE_TOOLS) {
  const connections = await db("engagement")
    .select()
    .from(toolConnection)
    .where(
      and(
        eq(toolConnection.teamId, teamId),
        inArray(toolConnection.userId, studentIds),
        eq(toolConnection.status, "connected"),
        eq(toolConnection.lastSyncStatus, "success")
      )
    );

  const summaries = await getActivitySummary({
    projectId,
    teamId,
    studentIds,
    days: timeWindowDays,
  });
  return summaries.map((summary) => ({
    studentId: summary.studentId,
    studentName: students.find(
      (student) => student.studentId === summary.studentId
    )!.studentName,
    projectId,
    commits: summary.byType.commit,
    pullRequests: summary.byType.pull_request,
    trelloCards: summary.bySource.trello,
    githubAvailable: connections.some(
      (connection) =>
        connection.userId === summary.studentId &&
        connection.provider === "github" &&
        connection.resourceId !== null &&
        connection.lastSyncedAt !== null
    ),
    trelloAvailable: connections.some(
      (connection) =>
        connection.userId === summary.studentId &&
        connection.provider === "trello" &&
        connection.resourceId !== null &&
        connection.lastSyncedAt !== null
    ),
  }));

  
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
    githubAvailable: true,
    trelloAvailable: true,
  }));
}