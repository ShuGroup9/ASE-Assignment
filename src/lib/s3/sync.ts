/**
 * @file src/lib/s3/sync.ts
 * @description Sync: fetch new activity from a tool, store it in the common format without duplicates,
 *              and record the run (activity history, "last synchronised" status).
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import "server-only";
import { and, desc, eq, gt, isNotNull, sql } from "drizzle-orm";
import { db } from "@/db/client";
import { activityEvent, syncRun, team, toolConnection, type SyncTrigger } from "@/db/engagement/schema";
import { record } from "@/lib/auth/audit";
import { getToolClient } from "./clients";
import { loadAccessToken } from "./connections";
import { ToolAuthError } from "./types";

const MINUTE = 60000;
/** Re-read a little before the last sync, to catch items the tool reports late. Upserts make this safe. */
const OVERLAP_MS = 24 * 60 * MINUTE;
/** A run still "running" after this is treated as dead (server restarted mid-sync). */
const STALE_RUN_MS = 10 * MINUTE;
/** How often a student may press "Sync now". */
export const MANUAL_SYNC_COOLDOWN_MS = MINUTE;

export type SyncOutcome =
  | { status: "success"; runId: number; fetched: number; added: number }
  | { status: "failed"; runId: number; error: string; needsReconnect: boolean }
  | { status: "skipped"; reason: "not_linked" | "disconnected" | "already_running" | "not_found" };

export async function syncConnection(connectionId: number, trigger: SyncTrigger, now = new Date()): Promise<SyncOutcome> {
  const [connection] = await db("engagement").select().from(toolConnection).where(eq(toolConnection.id, connectionId));
  if (!connection) return { status: "skipped", reason: "not_found" };
  if (connection.status === "disconnected") return { status: "skipped", reason: "disconnected" };
  if (!connection.resourceId || !connection.externalAccountId || !connection.externalAccountName) {
    return { status: "skipped", reason: "not_linked" };
  }

  const [running] = await db("engagement")
    .select({ id: syncRun.id })
    .from(syncRun)
    .where(
      and(
        eq(syncRun.connectionId, connectionId),
        eq(syncRun.status, "running"),
        gt(syncRun.startedAt, new Date(now.getTime() - STALE_RUN_MS)),
      ),
    );
  if (running) return { status: "skipped", reason: "already_running" };

  const [run] = await db("engagement")
    .insert(syncRun)
    .values({ connectionId, trigger, startedAt: now })
    .returning({ id: syncRun.id });

  const [teamRow] = await db("engagement").select({ projectId: team.projectId }).from(team).where(eq(team.id, connection.teamId));

  try {
    const accessToken = await loadAccessToken(connection.userId, connection.provider);
    if (!accessToken) throw new ToolAuthError("No stored token");

    const since = connection.lastSyncedAt ? new Date(connection.lastSyncedAt.getTime() - OVERLAP_MS) : null;
    const items = await getToolClient(connection.provider).fetchActivity({
      accessToken,
      account: { id: connection.externalAccountId, name: connection.externalAccountName },
      resourceId: connection.resourceId,
      since,
    });

    let added = 0;
    // Chunked so a large first sync stays well under PostgreSQL's parameter limit.
    for (let i = 0; i < items.length; i += 200) {
      const rows = await db("engagement")
        .insert(activityEvent)
        .values(
          items.slice(i, i + 200).map((item) => ({
            ...item,
            studentId: connection.userId,
            teamId: connection.teamId,
            projectId: teamRow.projectId,
            syncedAt: now,
          })),
        )
        .onConflictDoUpdate({
          target: [activityEvent.studentId, activityEvent.source, activityEvent.externalId],
          set: {
            // Relinking to another team moves the re-fetched items with it.
            teamId: sql`excluded.team_id`,
            projectId: sql`excluded.project_id`,
            title: sql`excluded.title`,
            url: sql`excluded.url`,
            metadata: sql`excluded.metadata`,
            syncedAt: sql`excluded.synced_at`,
          },
        })
        // xmax = 0 only on rows this statement inserted (not updated).
        .returning({ inserted: sql<boolean>`(xmax = 0)` });
      added += rows.filter((r) => r.inserted).length;
    }

    await finish(run.id, connectionId, { status: "success", fetched: items.length, added, now });
    return { status: "success", runId: run.id, fetched: items.length, added };
  } catch (err) {
    const needsReconnect = err instanceof ToolAuthError;
    const error = needsReconnect
      ? "Access was revoked or has expired. Please reconnect."
      : (err instanceof Error ? err.message : String(err)).slice(0, 500);
    await finish(run.id, connectionId, { status: "failed", error, needsReconnect, now });
    await record(
      { action: "TOOL_SYNC", targetType: "tool", targetId: `${connection.provider}:${connectionId}`, outcome: "denied", source: "S3" },
      null,
    ).catch(() => undefined);
    return { status: "failed", runId: run.id, error, needsReconnect };
  }
}

async function finish(
  runId: number,
  connectionId: number,
  result:
    | { status: "success"; fetched: number; added: number; now: Date }
    | { status: "failed"; error: string; needsReconnect: boolean; now: Date },
) {
  const finishedAt = new Date();
  if (result.status === "success") {
    await db("engagement")
      .update(syncRun)
      .set({ status: "success", finishedAt, itemsFetched: result.fetched, itemsAdded: result.added })
      .where(eq(syncRun.id, runId));
    await db("engagement")
      .update(toolConnection)
      .set({ lastSyncedAt: result.now, lastSyncStatus: "success", lastSyncError: null, status: "connected" })
      .where(and(eq(toolConnection.id, connectionId), eq(toolConnection.status, "connected")));
  } else {
    await db("engagement").update(syncRun).set({ status: "failed", finishedAt, error: result.error }).where(eq(syncRun.id, runId));
    await db("engagement")
      .update(toolConnection)
      .set({ lastSyncStatus: "failed", lastSyncError: result.error, ...(result.needsReconnect ? { status: "error" as const } : {}) })
      .where(and(eq(toolConnection.id, connectionId), sql`${toolConnection.status} <> 'disconnected'`));
  }
}

/** When the connection last started a sync, for the "Sync now" cooldown. */
export async function lastRunStartedAt(connectionId: number): Promise<Date | null> {
  const [row] = await db("engagement")
    .select({ startedAt: syncRun.startedAt })
    .from(syncRun)
    .where(eq(syncRun.connectionId, connectionId))
    .orderBy(desc(syncRun.startedAt))
    .limit(1);
  return row?.startedAt ?? null;
}

/** Scheduled sync: every connected, linked tool, one after another. */
export async function syncAllConnections(trigger: SyncTrigger = "scheduled") {
  const connections = await db("engagement")
    .select({ id: toolConnection.id })
    .from(toolConnection)
    .where(and(eq(toolConnection.status, "connected"), isNotNull(toolConnection.resourceId)))
    .orderBy(toolConnection.id);

  const totals = { connections: connections.length, success: 0, failed: 0, skipped: 0, added: 0 };
  for (const { id } of connections) {
    const outcome = await syncConnection(id, trigger);
    totals[outcome.status] += 1;
    if (outcome.status === "success") totals.added += outcome.added;
  }
  return totals;
}
