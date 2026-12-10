/**
 * @file src/app/api/admin/teams/[teamId]/route.ts
 * @description DELETE /api/admin/teams/[teamId]; admin deletes an empty team that has no tool history.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { z } from "zod";
import { deleteTeam } from "@/lib/admin/teams";
import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";

export const DELETE = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/admin/teams/[teamId]">) => {
  const actor = await requireRole(["admin"], new URL(req.url).pathname);
  await assertCsrf(req, actor);
  const teamId = z.coerce.number().int().positive().parse((await ctx.params).teamId);
  await deleteTeam(actor, teamId);
  return json({ ok: true });
});
