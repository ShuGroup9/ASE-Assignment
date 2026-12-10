/**
 * @file src/app/api/connections/[provider]/sync/route.ts
 * @description POST; "Sync now" for one of the student's tools (at most once a minute).
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import { HttpError, json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";
import { getConnection } from "@/lib/s3/connections";
import { providerFrom } from "@/lib/s3/http";
import { lastRunStartedAt, MANUAL_SYNC_COOLDOWN_MS, syncConnection } from "@/lib/s3/sync";

export const POST = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/connections/[provider]/sync">) => {
  const provider = providerFrom((await ctx.params).provider);
  const session = await requireRole(["student"], `/api/connections/${provider}/sync`);
  await assertCsrf(req, session);

  const connection = await getConnection(session.userId, provider);
  if (!connection || connection.status === "disconnected") throw new HttpError(409, "not_connected");
  const last = await lastRunStartedAt(connection.id);
  const wait = last ? last.getTime() + MANUAL_SYNC_COOLDOWN_MS - Date.now() : 0;
  if (wait > 0) {
    throw new HttpError(429, "too_soon", "Synced very recently. Please wait a minute.", { retryAfterSeconds: Math.ceil(wait / 1000) });
  }
  const sync = await syncConnection(connection.id, "manual");
  return json({ sync }, { status: sync.status === "failed" ? 502 : 200 });
});
