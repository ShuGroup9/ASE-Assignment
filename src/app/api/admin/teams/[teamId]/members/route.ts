/**
 * @file src/app/api/admin/teams/[teamId]/members/route.ts
 * @description POST /api/admin/teams/[teamId]/members; admin adds a student or a supervisor.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { z } from "zod";
import { addTeamMember } from "@/lib/admin/teams";
import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";

const body = z.object({ userId: z.uuid() });

export const POST = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/admin/teams/[teamId]/members">) => {
  const actor = await requireRole(["admin"], new URL(req.url).pathname);
  await assertCsrf(req, actor);
  const teamId = z.coerce.number().int().positive().parse((await ctx.params).teamId);
  const { userId } = body.parse(await req.json());
  await addTeamMember(actor, teamId, userId);
  return json({ ok: true }, { status: 201 });
});
