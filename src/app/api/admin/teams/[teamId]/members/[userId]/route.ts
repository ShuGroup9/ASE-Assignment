/**
 * @file src/app/api/admin/teams/[teamId]/members/[userId]/route.ts
 * @description DELETE /api/admin/teams/[teamId]/members/[userId]; admin removes someone from a team
 *              (a student's tools connected for that team are disconnected; collected activity is kept).
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { z } from "zod";
import { removeTeamMember } from "@/lib/admin/teams";
import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";

export const DELETE = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/admin/teams/[teamId]/members/[userId]">) => {
  const actor = await requireRole(["admin"], new URL(req.url).pathname);
  await assertCsrf(req, actor);
  const params = await ctx.params;
  const teamId = z.coerce.number().int().positive().parse(params.teamId);
  const userId = z.uuid().parse(params.userId);
  return json(await removeTeamMember(actor, teamId, userId));
});
