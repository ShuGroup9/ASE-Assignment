/**
 * @file src/app/api/connections/[provider]/route.ts
 * @description DELETE; the student disconnects a tool, optionally deleting what was collected from it.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import { z } from "zod";
import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";
import { disconnectTool } from "@/lib/s3/connections";
import { providerFrom } from "@/lib/s3/http";

const body = z.object({ deleteActivity: z.boolean().default(false) });

export const DELETE = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/connections/[provider]">) => {
  const provider = providerFrom((await ctx.params).provider);
  const session = await requireRole(["student"], `/api/connections/${provider}`);
  await assertCsrf(req, session);
  const { deleteActivity } = body.parse(await req.json().catch(() => ({})));
  const result = await disconnectTool(session.userId, provider, { deleteActivity, actor: session });
  return json({ ok: true, ...result });
});
