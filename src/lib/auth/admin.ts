/**
 * @file src/lib/auth/admin.ts
 * @description User administration; search users, change role, send single-use password reset links
 *              (rate limited), redeem them. Account deletion is in user-deletion.ts.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import "server-only";
import { and, asc, count, eq, gt, ilike, isNull, ne, or, type SQL } from "drizzle-orm";
import { db } from "@/db/client";
import { loginAttempt, passwordResetToken, user, type UserRole } from "@/db/auth/schema";
import type { AdminUserRow } from "@/components/auth/AdminUserTable";
import { getEnv } from "@/lib/env";
import { sendMail } from "@/lib/mailer";
import { record } from "./audit";
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, RESET_LINKS_PER_HOUR, RESET_TOKEN_TTL_MS } from "./config";
import { emailHash, hashPassword, randomToken, sha256Hex } from "./crypto";
import { HttpError } from "./http";
import { revokeAllSessions, type SessionInfo } from "./session";
import { lockStates } from "./sign-in";

export const USERS_PAGE_SIZE = 50;

/** Only the columns the admin table shows; never the password hash. */
export async function listUsers(q: { text?: string; role?: UserRole; page?: number }): Promise<{ rows: AdminUserRow[]; total: number }> {
  const where: SQL[] = [];
  if (q.text) {
    const pattern = `%${q.text.replace(/[\\%_]/g, "\\$&")}%`;
    where.push(or(ilike(user.displayName, pattern), ilike(user.email, pattern))!);
  }
  if (q.role) where.push(eq(user.role, q.role));
  // Erased accounts are tombstones kept only so old audit entries still resolve.
  const filter = and(isNull(user.erasedAt), ...where);

  const [rows, [{ total }]] = await Promise.all([
    db("auth")
      .select({
        id: user.id,
        displayName: user.displayName,
        email: user.email,
        role: user.role,
        status: user.status,
        deletionDueAt: user.deletionDueAt,
      })
      .from(user)
      .where(filter)
      .orderBy(asc(user.displayName), asc(user.id))
      .limit(USERS_PAGE_SIZE)
      .offset((Math.max(1, q.page ?? 1) - 1) * USERS_PAGE_SIZE),
    db("auth").select({ total: count() }).from(user).where(filter),
  ]);

  const locks = await lockStates(rows.map((r) => emailHash(r.email)));
  return {
    total,
    rows: rows.map(({ deletionDueAt, ...r }) => {
      const lockedUntil = locks.get(emailHash(r.email))?.lockedUntil;
      const base = { ...r, deletionDueAt: deletionDueAt?.toISOString() ?? null };
      return lockedUntil && r.status === "active"
        ? { ...base, status: "locked" as const, lockedUntil: lockedUntil.toISOString() }
        : { ...base, lockedUntil: null };
    }),
  };
}

export async function findUser(id: string) {
  const [row] = await db("auth").select().from(user).where(and(eq(user.id, id), isNull(user.erasedAt)));
  if (!row) throw new HttpError(404, "not_found", "That user no longer exists.");
  return row;
}

/** Refuse anything that would leave no active admin (accounts pending deletion don't count). */
export async function assertNotLastAdmin(target: { id: string; role: UserRole }): Promise<void> {
  if (target.role !== "admin") return;
  const [{ admins }] = await db("auth")
    .select({ admins: count() })
    .from(user)
    .where(and(eq(user.role, "admin"), eq(user.status, "active"), isNull(user.deletionDueAt), ne(user.id, target.id)));
  if (admins === 0) throw new HttpError(409, "last_admin", "There must always be at least one active admin.");
}

/** Change a role and sign the user out everywhere so the new role applies straight away. */
export async function changeRole(actor: SessionInfo, userId: string, role: UserRole): Promise<void> {
  const target = await findUser(userId);
  if (target.role === role) return;
  if (role !== "admin") await assertNotLastAdmin(target);

  await db("auth").update(user).set({ role }).where(eq(user.id, userId));
  await revokeAllSessions(userId);
  await record({ action: "ROLE_CHANGE", targetType: "user", targetId: `${userId} ${target.role}->${role}`, outcome: "success" }, actor);
}

/** Email a single-use, 30-minute reset link. At most RESET_LINKS_PER_HOUR per user per hour. */
export async function sendResetLink(actor: SessionInfo, userId: string, now = new Date()): Promise<{ email: string }> {
  const target = await findUser(userId);
  if (target.deletionDueAt) {
    throw new HttpError(409, "pending_deletion", "This account is waiting to be deleted. Cancel the deletion first.");
  }

  const [{ recent }] = await db("auth")
    .select({ recent: count() })
    .from(passwordResetToken)
    .where(and(eq(passwordResetToken.userId, userId), gt(passwordResetToken.createdAt, new Date(now.getTime() - 3_600_000))));
  if (recent >= RESET_LINKS_PER_HOUR) {
    throw new HttpError(429, "too_many_requests", `${RESET_LINKS_PER_HOUR} reset links were already sent to this user in the last hour. Try again later.`);
  }

  const token = randomToken();

  // A new link replaces any older unused one.
  await db("auth")
    .update(passwordResetToken)
    .set({ usedAt: now })
    .where(and(eq(passwordResetToken.userId, userId), isNull(passwordResetToken.usedAt)));
  await db("auth").insert(passwordResetToken).values({
    userId,
    tokenHash: sha256Hex(token),
    createdBy: actor.userId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + RESET_TOKEN_TTL_MS),
  });

  const link = new URL(`/reset-password/${token}`, getEnv().APP_BASE_URL).toString();
  await sendMail({
    to: target.email,
    subject: "Reset your EngageTrack 2.0 password",
    text: `Hello ${target.displayName},\n\nAn administrator has sent you a link to set a new password:\n\n${link}\n\nIt works once and expires in ${RESET_TOKEN_TTL_MS / 60000} minutes. If you did not expect this, contact your administrator.\n`,
  });
  await record({ action: "RESET_LINK_SENT", targetType: "user", targetId: userId, outcome: "success" }, actor);
  return { email: target.email };
}

/** Set a new password from a reset link. The token is consumed in one statement, so it can only work once. */
export async function redeemResetToken(rawToken: string, password: string, now = new Date()): Promise<void> {
  if (password.length < MIN_PASSWORD_LENGTH || password.length > MAX_PASSWORD_LENGTH) {
    throw new HttpError(400, "weak_password", `Use between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`);
  }

  const [consumed] = await db("auth")
    .update(passwordResetToken)
    .set({ usedAt: now })
    .where(
      and(
        eq(passwordResetToken.tokenHash, sha256Hex(rawToken)),
        isNull(passwordResetToken.usedAt),
        gt(passwordResetToken.expiresAt, now),
      ),
    )
    .returning({ userId: passwordResetToken.userId });
  if (!consumed) throw new HttpError(410, "token_invalid");

  const [account] = await db("auth")
    .update(user)
    .set({ passwordHash: await hashPassword(password) })
    .where(eq(user.id, consumed.userId))
    .returning({ id: user.id, role: user.role, email: user.email });
  await db("auth").insert(loginAttempt).values({ emailHash: emailHash(account.email), attemptedAt: now, success: true });
  await revokeAllSessions(consumed.userId);
  await record({ action: "PASSWORD_RESET", targetType: "user", targetId: account.id, outcome: "success" }, { userId: account.id, role: account.role });
}
