/**
 * @file src/app/api/admin/users/route.ts
 * @description GET /api/admin/users?q=&role=&page=; admin-only user search.
 *              POST /api/admin/users; admin creates an account and the person is emailed a set-password link.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { z } from "zod";
import { userRole } from "@/db/auth/schema";
import { listUsers } from "@/lib/auth/admin";
import { json, withAuthErrors } from "@/lib/auth/http";
import { inviteInput, inviteUser } from "@/lib/auth/invite";
import { assertCsrf, requireRole } from "@/lib/auth/session";

const query = z.object({
  q: z.string().trim().max(200).optional(),
  role: z.enum(userRole.enumValues).optional(),
  page: z.coerce.number().int().min(1).default(1),
});

export const GET = withAuthErrors(async (req: Request) => {
  const url = new URL(req.url);
  await requireRole(["admin"], url.pathname);
  const { q, role, page } = query.parse(Object.fromEntries(url.searchParams));
  return json({ ...(await listUsers({ text: q, role, page })), page });
});

export const POST = withAuthErrors(async (req: Request) => {
  const actor = await requireRole(["admin"], new URL(req.url).pathname);
  await assertCsrf(req, actor);
  const input = inviteInput.parse(await req.json());
  const { id, email, mailed } = await inviteUser(input, actor);
  return json({ id, email, inviteSent: mailed }, { status: 201 });
});
