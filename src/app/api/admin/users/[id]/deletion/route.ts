/**
 * @file src/app/api/admin/users/[id]/deletion/route.ts
 * @description POST schedules deletion of a user's account (disabled now, erased after the grace period);
 *              DELETE cancels it. Admin only.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { z } from "zod";
import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";
import { cancelDeletion, scheduleDeletion } from "@/lib/auth/user-deletion";

type Ctx = RouteContext<"/api/admin/users/[id]/deletion">;

async function authorise(req: Request, ctx: Ctx) {
  const actor = await requireRole(["admin"], new URL(req.url).pathname);
  await assertCsrf(req, actor);
  return { actor, id: z.uuid().parse((await ctx.params).id) };
}

export const POST = withAuthErrors(async (req: Request, ctx: Ctx) => {
  const { actor, id } = await authorise(req, ctx);
  const { deletionDueAt } = await scheduleDeletion(actor, id);
  return json({ deletionDueAt: deletionDueAt.toISOString() }, { status: 202 });
});

export const DELETE = withAuthErrors(async (req: Request, ctx: Ctx) => {
  const { actor, id } = await authorise(req, ctx);
  await cancelDeletion(actor, id);
  return json({ ok: true });
});
