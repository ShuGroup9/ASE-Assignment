/**
 * @file src/lib/s3/connections.ts
 * @description Tool connections: consent, connecting (token stored encrypted), linking the team repository
 *              or board, the status overview, and disconnecting (also used by the S2 delete workflow).
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import "server-only";
import { and, desc, eq, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import type { UserRole } from "@/db/auth/schema";
import { activityEvent, syncRun, toolConnection, toolConsent, TOOL_PROVIDERS, type ToolProvider } from "@/db/engagement/schema";
import { record } from "@/lib/auth/audit";
import { HttpError } from "@/lib/auth/http";
import { tokenVault } from "@/lib/auth/token-vault";
import { getToolClient, isToolConfigured } from "./clients";
import { NOTICE_VERSION, TOOL_NOTICES } from "./providers";
import { getStudentTeams } from "./teams";
import type { TokenSet } from "./types";

export interface Actor {
  userId: string;
  role: UserRole;
}

export type ToolConnectionRow = typeof toolConnection.$inferSelect;
export type SyncRunRow = typeof syncRun.$inferSelect;

/* Consent */

export async function hasCurrentConsent(userId: string, provider: ToolProvider): Promise<boolean> {
  const [row] = await db("engagement")
    .select({ id: toolConsent.id })
    .from(toolConsent)
    .where(
      and(eq(toolConsent.userId, userId), eq(toolConsent.provider, provider), eq(toolConsent.noticeVersion, NOTICE_VERSION)),
    );
  return !!row;
}

export async function recordConsent(actor: Actor, provider: ToolProvider, now = new Date()): Promise<void> {
  await db("engagement")
    .insert(toolConsent)
    .values({ userId: actor.userId, provider, noticeVersion: NOTICE_VERSION, consentedAt: now })
    .onConflictDoNothing();
  await record(
    { action: "TOOL_CONSENT", targetType: "tool", targetId: `${provider}:v${NOTICE_VERSION}`, outcome: "success", source: "S3" },
    actor,
  );
}

/* Connecting */

const noTeamError = () => new HttpError(409, "no_team", "You need to be in a team before connecting a tool.");

/**
 * Store the token and (re)create the connection. The student picks the team and repository/board next;
 * until then the connection points at the team it was linked to before, or the student's first team.
 */
export async function completeConnection(actor: Actor, provider: ToolProvider, tokens: TokenSet, now = new Date()) {
  if (!(await hasCurrentConsent(actor.userId, provider))) {
    throw new HttpError(403, "consent_required", "Please read and accept what this tool collects first.");
  }
  const teams = await getStudentTeams(actor.userId);
  if (teams.length === 0) throw noTeamError();

  const account = await getToolClient(provider).getAccount(tokens.accessToken);
  // Encrypted by the S1 token vault (src/lib/auth/token-vault.ts); only ciphertext reaches auth_db.
  await tokenVault.put(actor.userId, provider, tokens);

  const [existing] = await db("engagement")
    .select()
    .from(toolConnection)
    .where(and(eq(toolConnection.userId, actor.userId), eq(toolConnection.provider, provider)));
  // Same account as before: keep the linked repository/board. A different account starts over.
  const keepResource = existing?.externalAccountId === account.id;
  const keepTeam = keepResource && teams.some((t) => t.teamId === existing.teamId);
  const values = {
    teamId: keepTeam ? existing.teamId : teams[0].teamId,
    externalAccountId: account.id,
    externalAccountName: account.name,
    resourceId: keepTeam ? existing.resourceId : null,
    resourceName: keepTeam ? existing.resourceName : null,
    status: "connected" as const,
    connectedAt: now,
    disconnectedAt: null,
    lastSyncError: null,
  };
  await db("engagement")
    .insert(toolConnection)
    .values({ userId: actor.userId, provider, ...values })
    .onConflictDoUpdate({ target: [toolConnection.userId, toolConnection.provider], set: values });

  await record({ action: "TOOL_CONNECT", targetType: "tool", targetId: provider, outcome: "success", source: "S3" }, actor);
  return account;
}

export async function getConnection(userId: string, provider: ToolProvider): Promise<ToolConnectionRow | null> {
  const [row] = await db("engagement")
    .select()
    .from(toolConnection)
    .where(and(eq(toolConnection.userId, userId), eq(toolConnection.provider, provider)));
  return row ?? null;
}

/** The decrypted access token, or null if none is stored. */
export async function loadAccessToken(userId: string, provider: ToolProvider): Promise<string | null> {
  return (await tokenVault.get(userId, provider))?.accessToken ?? null;
}

const requireLive = async (userId: string, provider: ToolProvider) => {
  const connection = await getConnection(userId, provider);
  const token = connection && connection.status !== "disconnected" ? await loadAccessToken(userId, provider) : null;
  if (!connection || !token) throw new HttpError(409, "not_connected", `${TOOL_NOTICES[provider].name} is not connected.`);
  return { connection, token };
};

/** Repositories/boards the student can pick from. */
export async function listResources(userId: string, provider: ToolProvider) {
  const { token } = await requireLive(userId, provider);
  return getToolClient(provider).listResources(token);
}

/**
 * Link the repository/board to one of the student's teams (the connection's current team if none is given).
 * Only a team the student is in, and a repository/board their own account can see, is accepted.
 */
export async function linkResource(actor: Actor, provider: ToolProvider, resourceId: string, teamId?: number): Promise<ToolConnectionRow> {
  const { connection, token } = await requireLive(actor.userId, provider);
  const teams = await getStudentTeams(actor.userId);
  const targetTeamId = teamId ?? connection.teamId;
  if (!teams.some((t) => t.teamId === targetTeamId)) {
    throw teams.length === 0 ? noTeamError() : new HttpError(400, "unknown_team", "You're not in that team.");
  }
  const resource = (await getToolClient(provider).listResources(token)).find((r) => r.id === resourceId);
  if (!resource) throw new HttpError(400, "unknown_resource", `That ${TOOL_NOTICES[provider].resourceNoun} isn't available to your account.`);

  const [updated] = await db("engagement")
    .update(toolConnection)
    .set({
      teamId: targetTeamId,
      resourceId: resource.id,
      resourceName: resource.name,
      lastSyncedAt: null,
      lastSyncStatus: null,
      lastSyncError: null,
    })
    .where(eq(toolConnection.id, connection.id))
    .returning();
  await record(
    { action: "TOOL_LINK", targetType: "tool", targetId: `${provider}:team-${targetTeamId}:${resource.id}`.slice(0, 200), outcome: "success", source: "S3" },
    actor,
  );
  return updated;
}

/* Status */

export interface ToolOverview {
  provider: ToolProvider;
  configured: boolean;
  consented: boolean;
  connection: ToolConnectionRow | null;
  recentRuns: SyncRunRow[];
}

export async function getToolOverview(userId: string, runsPerTool = 5): Promise<ToolOverview[]> {
  const [connections, consents] = await Promise.all([
    db("engagement").select().from(toolConnection).where(eq(toolConnection.userId, userId)),
    db("engagement")
      .select({ provider: toolConsent.provider })
      .from(toolConsent)
      .where(and(eq(toolConsent.userId, userId), eq(toolConsent.noticeVersion, NOTICE_VERSION))),
  ]);
  return Promise.all(
    TOOL_PROVIDERS.map(async (provider) => {
      const connection = connections.find((c) => c.provider === provider) ?? null;
      const recentRuns = connection
        ? await db("engagement")
            .select()
            .from(syncRun)
            .where(eq(syncRun.connectionId, connection.id))
            .orderBy(desc(syncRun.startedAt), desc(syncRun.id))
            .limit(runsPerTool)
        : [];
      return {
        provider,
        configured: isToolConfigured(provider),
        consented: consents.some((c) => c.provider === provider),
        connection,
        recentRuns,
      };
    }),
  );
}

/** Connection status for several students at once (supervisor views, S2). */
export async function getConnectionsFor(studentIds: string[]): Promise<ToolConnectionRow[]> {
  if (studentIds.length === 0) return [];
  return db("engagement").select().from(toolConnection).where(inArray(toolConnection.userId, studentIds));
}

/* Disconnecting */

export interface DisconnectOptions {
  /** Also delete the activity already collected from this tool. */
  deleteActivity?: boolean;
  /** Who asked: the student, or a supervisor/admin through the S2 delete workflow. */
  actor: Actor;
  now?: Date;
}

export interface DisconnectResult {
  provider: ToolProvider;
  wasConnected: boolean;
  activityDeleted: number;
}

/**
 * Stop collecting from one tool: revoke the token at the tool (best effort), delete it here, mark the
 * connection disconnected, and optionally delete the collected activity. Safe to call more than once.
 */
export async function disconnectTool(studentId: string, provider: ToolProvider, options: DisconnectOptions): Promise<DisconnectResult> {
  const now = options.now ?? new Date();
  let token: string | null = null;
  try {
    token = await loadAccessToken(studentId, provider);
  } catch {
    // Unreadable token (e.g. rotated key): nothing to revoke, but still delete it below.
  }
  if (token) {
    try {
      await getToolClient(provider).revoke(token);
    } catch (err) {
      console.warn(`[s3] could not revoke ${provider} token:`, err instanceof Error ? err.message : err);
    }
  }
  await tokenVault.delete(studentId, provider);

  const updated = await db("engagement")
    .update(toolConnection)
    .set({ status: "disconnected", disconnectedAt: now })
    .where(and(eq(toolConnection.userId, studentId), eq(toolConnection.provider, provider), inArray(toolConnection.status, ["connected", "error"])))
    .returning({ id: toolConnection.id });

  let activityDeleted = 0;
  if (options.deleteActivity) {
    const deleted = await db("engagement")
      .delete(activityEvent)
      .where(and(eq(activityEvent.studentId, studentId), eq(activityEvent.source, provider)))
      .returning({ id: activityEvent.id });
    activityDeleted = deleted.length;
  }

  await record(
    {
      action: "TOOL_DISCONNECT",
      targetType: "tool",
      targetId: `${provider}:${studentId}${options.deleteActivity ? ":data-deleted" : ""}`,
      outcome: "success",
      source: "S3",
    },
    options.actor,
  );
  return { provider, wasConnected: updated.length > 0 || !!token, activityDeleted };
}

/** Every tool for one student. Entry point for the S2 delete workflow. */
export async function disconnectAllTools(studentId: string, options: DisconnectOptions): Promise<DisconnectResult[]> {
  const results: DisconnectResult[] = [];
  for (const provider of TOOL_PROVIDERS) results.push(await disconnectTool(studentId, provider, options));
  return results;
}
