/**
 * @file src/app/api/auth/keep-alive/route.ts
 * @description POST /api/auth/keep-alive; "Stay signed in"; pushes the idle timeout back. 401 if already expired.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireSession } from "@/lib/auth/session";

export const POST = withAuthErrors(async (req: Request) => {
  const s = await requireSession();
  await assertCsrf(req, s);
  return json({ idleExpiresAt: s.idleExpiresAt.toISOString() });
});
