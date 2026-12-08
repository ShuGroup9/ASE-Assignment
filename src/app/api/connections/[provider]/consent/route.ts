/**
 * @file src/app/api/connections/[provider]/consent/route.ts
 * @description POST; the student accepts what this tool collects (required before connecting).
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";
import { recordConsent } from "@/lib/s3/connections";
import { providerFrom } from "@/lib/s3/http";

export const POST = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/connections/[provider]/consent">) => {
  const provider = providerFrom((await ctx.params).provider);
  const session = await requireRole(["student"], `/api/connections/${provider}/consent`);
  await assertCsrf(req, session);
  await recordConsent(session, provider);
  return json({ ok: true });
});
