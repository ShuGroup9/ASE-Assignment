/**
 * @file src/app/(app)/connections/page.tsx
 * @description /connections (students); what each tool collects, connect, linked repository/board,
 *              last synchronised status, sync history and disconnect.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import type { Metadata } from "next";
import ToolConnections, { type ToolView } from "@/components/s3/ToolConnections";
import { requirePageSession } from "@/lib/auth/session";
import { getToolOverview } from "@/lib/s3/connections";
import { isToolProvider } from "@/lib/s3/providers";
import { getStudentTeam } from "@/lib/s3/teams";

export const metadata: Metadata = { title: "Connected tools" };

const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : undefined);

export default async function ConnectionsPage({ searchParams }: PageProps<"/connections">) {
  const { userId, csrfToken } = await requirePageSession();
  const params = await searchParams;
  const [overview, team] = await Promise.all([getToolOverview(userId), getStudentTeam(userId)]);

  const tools: ToolView[] = overview.map((t) => ({
    provider: t.provider,
    configured: t.configured,
    consented: t.consented,
    connection: t.connection && {
      status: t.connection.status,
      accountName: t.connection.externalAccountName,
      resourceName: t.connection.resourceName,
      connectedAt: t.connection.connectedAt.toISOString(),
      lastSyncedAt: t.connection.lastSyncedAt?.toISOString() ?? null,
      lastSyncStatus: t.connection.lastSyncStatus,
      lastSyncError: t.connection.lastSyncError,
    },
    recentRuns: t.recentRuns.map((r) => ({
      id: r.id,
      trigger: r.trigger,
      status: r.status,
      startedAt: r.startedAt.toISOString(),
      itemsAdded: r.itemsAdded,
      error: r.error,
    })),
  }));

  const connected = first(params.connected);
  const tool = first(params.tool);
  const error = first(params.error);
  const flash = {
    connected: isToolProvider(connected) ? connected : undefined,
    tool: isToolProvider(tool) ? tool : undefined,
    error: error?.slice(0, 50),
  };

  return <ToolConnections tools={tools} csrfToken={csrfToken} teamName={team?.teamName ?? null} flash={flash} />;
}
