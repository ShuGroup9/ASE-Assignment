/**
 * @file src/app/api/admin/projects/route.ts
 * @description POST /api/admin/projects; admin creates a project.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { z } from "zod";
import { createProject, nameInput } from "@/lib/admin/teams";
import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";

const body = z.object({ name: nameInput });

export const POST = withAuthErrors(async (req: Request) => {
  const actor = await requireRole(["admin"], new URL(req.url).pathname);
  await assertCsrf(req, actor);
  const { name } = body.parse(await req.json());
  return json(await createProject(actor, name), { status: 201 });
});
