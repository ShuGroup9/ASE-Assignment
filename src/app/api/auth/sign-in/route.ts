/**
 * @file src/app/api/auth/sign-in/route.ts
 * @description POST /api/auth/sign-in; checks credentials, sets the session cookie, says where to go next.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { z } from "zod";
import { homeFor, MAX_PASSWORD_LENGTH } from "@/lib/auth/config";
import { json, withAuthErrors } from "@/lib/auth/http";
import { assertSameOrigin } from "@/lib/auth/session";
import { signIn } from "@/lib/auth/sign-in";

const body = z.object({
  email: z.string().trim().min(1).max(320),
  password: z.string().min(1).max(MAX_PASSWORD_LENGTH),
});

export const POST = withAuthErrors(async (req: Request) => {
  await assertSameOrigin(req);
  const { email, password } = body.parse(await req.json());
  const result = await signIn(email, password);

  if (result.ok) return json({ redirectTo: homeFor(result.role) });
  if (result.reason === "locked") {
    return json({ error: "locked", lockedUntil: result.lockedUntil.toISOString() }, { status: 423 });
  }
  return json({ error: "invalid_credentials", attemptsRemaining: result.attemptsRemaining }, { status: 401 });
});
