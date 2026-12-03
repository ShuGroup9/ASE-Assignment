/**
 * @file src/app/api/admin/users/[id]/reset-link/route.ts
 * @description POST /api/admin/users/[id]/reset-link; emails the user a single-use 30-minute reset link.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { z } from "zod";
import { sendResetLink } from "@/lib/auth/admin";
import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";

export const POST = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/admin/users/[id]/reset-link">) => {
  const actor = await requireRole(["admin"], new URL(req.url).pathname);
  await assertCsrf(req, actor);
  const id = z.uuid().parse((await ctx.params).id);
  const { email } = await sendResetLink(actor, id);
  return json({ sentTo: email }, { status: 202 });
});
