/**
 * @file src/app/api/admin/teams/route.ts
 * @description POST /api/admin/teams; admin creates a team in a project.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { z } from "zod";
import { createTeam, nameInput } from "@/lib/admin/teams";
import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";

const body = z.object({ projectId: z.number().int().positive(), name: nameInput });

export const POST = withAuthErrors(async (req: Request) => {
  const actor = await requireRole(["admin"], new URL(req.url).pathname);
  await assertCsrf(req, actor);
  const { projectId, name } = body.parse(await req.json());
  return json(await createTeam(actor, projectId, name), { status: 201 });
});
