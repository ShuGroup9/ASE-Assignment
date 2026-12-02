/**
 * @file src/app/api/admin/users/[id]/role/route.ts
 * @description PATCH /api/admin/users/[id]/role; admin changes a user's role -> the user's sessions are revoked.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { z } from "zod";
import { userRole } from "@/db/auth/schema";
import { changeRole } from "@/lib/auth/admin";
import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";

const body = z.object({ role: z.enum(userRole.enumValues) });

export const PATCH = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/admin/users/[id]/role">) => {
  const actor = await requireRole(["admin"], new URL(req.url).pathname);
  await assertCsrf(req, actor);
  const id = z.uuid().parse((await ctx.params).id);
  const { role } = body.parse(await req.json());
  await changeRole(actor, id, role);
  return json({ ok: true });
});
