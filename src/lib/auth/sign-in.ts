/**
 * @file src/lib/auth/sign-in.ts
 * @description Sign-in, sign-out; lockout check, password verification, new session, audit of each outcome.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import "server-only";
import { and, eq, gt, inArray } from "drizzle-orm";
import { db } from "@/db/client";
import { loginAttempt, user, type UserRole } from "@/db/auth/schema";
import { record } from "./audit";
import { LOCKOUT_MAX_FAILURES, LOCKOUT_WINDOW_MS } from "./config";
import { dummyVerify, emailHash, verifyPassword } from "./crypto";
import { lockState, type LockState } from "./lockout";
import { createSession, revokeSession } from "./session";

export type SignInResult =
  | { ok: true; role: UserRole }
  | { ok: false; reason: "invalid"; attemptsRemaining: number }
  | { ok: false; reason: "locked"; lockedUntil: Date };

/** Lock state for several email hashes in one query. */
export async function lockStates(hashes: string[], now = new Date()): Promise<Map<string, LockState>> {
  const rows = hashes.length
    ? await db("auth")
        .select({ emailHash: loginAttempt.emailHash, attemptedAt: loginAttempt.attemptedAt, success: loginAttempt.success })
        .from(loginAttempt)
        .where(
          and(
            inArray(loginAttempt.emailHash, hashes),
            gt(loginAttempt.attemptedAt, new Date(now.getTime() - LOCKOUT_WINDOW_MS)),
          ),
        )
    : [];
  return new Map(hashes.map((h) => [h, lockState(rows.filter((r) => r.emailHash === h), now)]));
}

/**
 * Unknown email, wrong password and disabled account all give the same "invalid" answer.
 * A locked account is refused before the password is checked. Onley sets the session cookie on success.
 */
export async function signIn(email: string, password: string, now = new Date()): Promise<SignInResult> {
  const hash = emailHash(email);
  const before = (await lockStates([hash], now)).get(hash)!;

  if (before.lockedUntil) {
    await record({ action: "ACCOUNT_LOCKED", targetType: "account", outcome: "locked" });
    return { ok: false, reason: "locked", lockedUntil: before.lockedUntil };
  }

  const [account] = await db("auth").select().from(user).where(eq(user.email, email.trim().toLowerCase()));
  const valid = account ? await verifyPassword(account.passwordHash, password) : (await dummyVerify(password), false);

  if (!account || !valid || account.status !== "active" || account.deletionDueAt) {
    await db("auth").insert(loginAttempt).values({ emailHash: hash, attemptedAt: now, success: false });
    await record({ action: "SIGN_IN", targetType: "account", outcome: "denied" });
    const failures = before.failures + 1;
    if (failures >= LOCKOUT_MAX_FAILURES) {
      await record({ action: "ACCOUNT_LOCKED", targetType: "account", outcome: "locked" });
      const lockedUntil = (await lockStates([hash], now)).get(hash)!.lockedUntil ?? new Date(now.getTime() + LOCKOUT_WINDOW_MS);
      return { ok: false, reason: "locked", lockedUntil };
    }
    return { ok: false, reason: "invalid", attemptsRemaining: LOCKOUT_MAX_FAILURES - failures };
  }

  await db("auth").insert(loginAttempt).values({ emailHash: hash, attemptedAt: now, success: true });
  await createSession(account.id, now);
  await record({ action: "SIGN_IN", targetType: "account", targetId: account.id, outcome: "success" }, { userId: account.id, role: account.role });
  return { ok: true, role: account.role };
}

/** Idempotent: an unknown or already-revoked token is fine. */
export async function signOut(token: string, role: UserRole | null): Promise<void> {
  const userId = await revokeSession(token);
  if (userId) {
    await record({ action: "SIGN_OUT", targetType: "session", outcome: "success" }, role ? { userId, role } : null);
  }
}
