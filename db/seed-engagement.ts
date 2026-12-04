import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { and, eq } from "drizzle-orm";
import * as engagementSchema from "../src/db/engagement/schema";
import {
  project,
  team,
  teamMember,
  alertRule,
  demoActivity,
} from "../src/db/engagement/schema";

    const demoTeams = [
    {
        name: "Team 9",
        members: [1, 2, 3, 4, 101],
    },
    {
        name: "Team 10",
        members: [5, 6, 7, 8, 101],
    },
    {
        name: "Team 11",
        members: [9, 10, 11, 12, 102],
    },
    ];
    const demoStudentActivity = [
    { student: 1, commits: 5, pullRequests: 1, trelloCards: 2 },
    { student: 2, commits: 12, pullRequests: 3, trelloCards: 4 },
    { student: 3, commits: 25, pullRequests: 5, trelloCards: 8 },
    { student: 4, commits: 18, pullRequests: 2, trelloCards: 3 },
    { student: 5, commits: 3, pullRequests: 1, trelloCards: 1 },
    { student: 6, commits: 15, pullRequests: 3, trelloCards: 5 },
    { student: 7, commits: 28, pullRequests: 6, trelloCards: 9 },
    { student: 8, commits: 22, pullRequests: 4, trelloCards: 6 },
    { student: 9, commits: 8, pullRequests: 2, trelloCards: 3 },
    { student: 10, commits: 14, pullRequests: 3, trelloCards: 4 },
    { student: 11, commits: 30, pullRequests: 7, trelloCards: 10 },
    { student: 12, commits: 6, pullRequests: 1, trelloCards: 2 },
    ];
async function main() {
  const deployEnv = process.env.DEPLOY_ENV ?? "local";

  if (deployEnv === "production") {
    throw new Error("Refusing to seed demo engagement data in production.");
  }

  const url = process.env.ENGAGEMENT_DATABASE_URL;

  if (!url) {
    throw new Error("Set ENGAGEMENT_DATABASE_URL (see .env.example)");
  }

  const pool = new Pool({
    connectionString: url,
    max: 1,
  });

  try {
    const db = drizzle(pool, {
      schema: engagementSchema,
    });

    await db.transaction(async (tx) => {
      const [existingProject] = await tx
        .select()
        .from(project)
        .where(eq(project.name, "EngageTrack Demo Project"));

      const demoProject = existingProject ?? (
        await tx
          .insert(project)
          .values({
            name: "EngageTrack Demo Project",
          })
          .returning()
      )[0];

      console.log(`[seed-engagement] Project ready: ${demoProject.name}`);

      await tx
        .insert(team)
        .values([
          {
            projectId: demoProject.id,
            name: "Team 9",
          },
          {
            projectId: demoProject.id,
            name: "Team 10",
          },
          {
            projectId: demoProject.id,
            name: "Team 11",
          },
        ])
        .onConflictDoNothing({
          target: team.name,
        });

      console.log("[seed-engagement] Demo teams ready.");
            for (const demoTeam of demoTeams) {
        const [selectedTeam] = await tx
          .select()
          .from(team)
          .where(
            and(
              eq(team.name, demoTeam.name),
              eq(team.projectId, demoProject.id)
            )
          );

        if (!selectedTeam) {
          throw new Error(`Team not found: ${demoTeam.name}`);
        }

        for (const member of demoTeam.members) {
          const userId =
            `00000000-0000-4000-8000-${String(member).padStart(12, "0")}`;

          const [existingMember] = await tx
            .select()
            .from(teamMember)
            .where(
              and(
                eq(teamMember.teamId, selectedTeam.id),
                eq(teamMember.userId, userId)
              )
            );

          if (!existingMember) {
            await tx.insert(teamMember).values({
              teamId: selectedTeam.id,
              userId,
            });
          }
        }
      }

      console.log("[seed-engagement] Team memberships ready.");
            await tx
        .insert(alertRule)
        .values({
          projectId: demoProject.id,
          metric: "commits",
          redThreshold: 10,
          greenThreshold: 20,
          timeWindowDays: 7,
        })
        .onConflictDoNothing({
          target: [alertRule.projectId, alertRule.metric],
        });

      console.log("[seed-engagement] Alert configuration ready.");
            await tx
        .insert(demoActivity)
        .values(
          demoStudentActivity.map((student) => ({
            studentId:
              `00000000-0000-4000-8000-${String(student.student).padStart(12, "0")}`,
            projectId: demoProject.id,
            commits: student.commits,
            pullRequests: student.pullRequests,
            trelloCards: student.trelloCards,
            timeWindowDays: 7,
          }))
        )
        .onConflictDoNothing({
          target: [
            demoActivity.studentId,
            demoActivity.projectId,
            demoActivity.timeWindowDays,
          ],
        });

      console.log("[seed-engagement] Demo student activity ready.");
    });
  } finally {
    await pool.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});