/**
 * @file src/app/api/auth/reset-password/route.ts
 * @description POST /api/auth/reset-password; redeems a single-use reset token and sets a new password.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { z } from "zod";
import { redeemResetToken } from "@/lib/auth/admin";
import { json, withAuthErrors } from "@/lib/auth/http";
import { assertSameOrigin } from "@/lib/auth/session";

const body = z.object({ token: z.string().min(1).max(200), password: z.string().max(1024) });

export const POST = withAuthErrors(async (req: Request) => {
  await assertSameOrigin(req);
  const { token, password } = body.parse(await req.json());
  await redeemResetToken(token, password);
  return json({ redirectTo: "/sign-in?notice=password-reset" });
});
