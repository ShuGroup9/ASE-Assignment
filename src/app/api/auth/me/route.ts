/**
 * @file src/app/api/auth/me/route.ts
 * @description GET /api/auth/me; the signed-in user, idle expiry and CSRF token. Not counted as activity.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { json, notSignedInError, withAuthErrors } from "@/lib/auth/http";
import { peekSession } from "@/lib/auth/session";

export const GET = withAuthErrors(async () => {
  const s = await peekSession();
  if (!s) throw notSignedInError();
  return json({
    userId: s.userId,
    role: s.role,
    displayName: s.displayName,
    idleExpiresAt: s.idleExpiresAt.toISOString(),
    csrfToken: s.csrfToken,
  });
});
