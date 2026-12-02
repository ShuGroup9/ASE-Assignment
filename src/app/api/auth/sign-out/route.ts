/**
 * @file src/app/api/auth/sign-out/route.ts
 * @description POST /api/auth/sign-out; revokes the session and clears the cookie.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, clearSessionCookie, peekSession, readSessionToken } from "@/lib/auth/session";
import { signOut } from "@/lib/auth/sign-in";

export const POST = withAuthErrors(async (req: Request) => {
  const token = await readSessionToken();
  if (token) {
    const s = await peekSession();
    if (s) await assertCsrf(req, s);
    await signOut(token, s?.role ?? null);
  }
  await clearSessionCookie();
  return json({ redirectTo: "/sign-in" });
});
