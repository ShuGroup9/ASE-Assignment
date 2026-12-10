/**
 * @file src/lib/auth/user-deletion.ts
 * @description Admin-only account deletion with a grace period: scheduling disables the account at once,
 *              an admin can cancel within DELETION_GRACE_DAYS, then the purge job erases the personal data.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 *
 * Accounts belong to the school, so only admins schedule or cancel deletions; users cannot delete themselves.
 */

import "server-only";
import { and, eq, isNull, lte } from "drizzle-orm";
import { db, type Database } from "@/db/client";
import { loginAttempt, oauthToken, passwordResetToken, user } from "@/db/auth/schema";
import { session } from "@/db/session/schema";
import { assertNotLastAdmin, findUser } from "./admin";
import { record } from "./audit";
import { DELETION_GRACE_DAYS } from "./config";
import { emailHash, hashPassword, randomToken } from "./crypto";
import { eraseToolData } from "@/lib/s3/erasure";
import { HttpError } from "./http";
import { revokeAllSessions, type SessionInfo } from "./session";

const DAY_MS = 86400000;

/** Disable the account now and erase it after the grace period. Idempotent: an existing date is kept. */
export async function scheduleDeletion(actor: SessionInfo, userId: string, now = new Date()): Promise<{ deletionDueAt: Date }> {
  const target = await findUser(userId);
  if (target.deletionDueAt) return { deletionDueAt: target.deletionDueAt };
  if (target.id === actor.userId) {
    throw new HttpError(409, "self_deletion", "You can't delete your own account. Ask another admin.");
  }
  await assertNotLastAdmin(target);

  const deletionDueAt = new Date(now.getTime() + DELETION_GRACE_DAYS * DAY_MS);
  await db("auth").update(user).set({ deletionDueAt }).where(eq(user.id, userId));
  // Signed out everywhere, and any reset link stops working.
  await revokeAllSessions(userId, now);
  await db("auth")
    .update(passwordResetToken)
    .set({ usedAt: now })
    .where(and(eq(passwordResetToken.userId, userId), isNull(passwordResetToken.usedAt)));
  await record({ action: "USER_DELETION_SCHEDULED", targetType: "user", targetId: userId, outcome: "success" }, actor);
  return { deletionDueAt };
}

/** Undo a scheduled deletion; the account works again straight away. */
export async function cancelDeletion(actor: SessionInfo, userId: string): Promise<void> {
  const target = await findUser(userId);
  if (!target.deletionDueAt) return;
  await db("auth").update(user).set({ deletionDueAt: null }).where(eq(user.id, userId));
  await record({ action: "USER_DELETION_CANCELLED", targetType: "user", targetId: userId, outcome: "success" }, actor);
}

/** `engagement` is optional so callers that only touch auth/session (e.g. tests) can leave it out. */
type Dbs = { auth: Database<"auth">; session: Database<"session">; engagement?: Database<"engagement"> };

/** Erase every account whose grace period has ended. Run by the purge job. Returns how many were erased. */
export async function eraseDueUsers(
  now = new Date(),
  dbs: Dbs = { auth: db("auth"), session: db("session"), engagement: db("engagement") },
): Promise<number> {
  const due = await dbs.auth
    .select({ id: user.id, email: user.email })
    .from(user)
    .where(and(lte(user.deletionDueAt, now), isNull(user.erasedAt)));

  for (const target of due) {
    await eraseUser(target, now, dbs);
  }
  return due.length;
}

async function eraseUser(target: { id: string; email: string }, now: Date, dbs: Dbs): Promise<void> {
  // Unusable password: a hash of a random value nobody knows (the column must hold an Argon2id hash).
  const passwordHash = await hashPassword(randomToken());

  await dbs.auth.transaction(async (tx) => {
    await tx.delete(loginAttempt).where(eq(loginAttempt.emailHash, emailHash(target.email)));
    await tx.delete(passwordResetToken).where(eq(passwordResetToken.userId, target.id));
    await tx.delete(oauthToken).where(eq(oauthToken.userId, target.id));
    await tx
      .update(user)
      .set({
        email: `deleted-${target.id}@deleted.invalid`,
        displayName: "Deleted user",
        passwordHash,
        status: "disabled",
        erasedAt: now,
      })
      .where(eq(user.id, target.id));
  });
  await dbs.session.delete(session).where(eq(session.userId, target.id));

  // engagement_db: when S2-S4 store per-user data, delete or anonymise it here too.
  // S3: activity, tool connections, sync history and consents.
  if (dbs.engagement) await eraseToolData(target.id, dbs.engagement);

  await record({ action: "USER_ERASED", targetType: "user", targetId: target.id, outcome: "success" }, null, dbs.auth);
}
