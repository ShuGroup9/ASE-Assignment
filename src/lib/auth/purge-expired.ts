/**
 * @file src/lib/auth/purge-expired.ts
 * @description Housekeeping; deletes expired/revoked sessions, old login attempts and used/expired reset tokens,
 *              and erases accounts whose deletion grace period has ended.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import "server-only";
import { and, isNotNull, lt, or } from "drizzle-orm";
import { db, type Database } from "@/db/client";
import { loginAttempt, passwordResetToken } from "@/db/auth/schema";
import { session } from "@/db/session/schema";
import { eraseDueUsers } from "./user-deletion";

const DAY_MS = 86400000;

export interface PurgeResult {
  sessions: number;
  attempts: number;
  resetTokens: number;
  erasedUsers: number;
}

/** Tests pass their own clients; the app uses the shared ones. */
export async function purgeExpired(
  now = new Date(),
  dbs: { auth: Database<"auth">; session: Database<"session">; engagement?: Database<"engagement"> } = {
    auth: db("auth"),
    session: db("session"),
    engagement: db("engagement"),
  },
): Promise<PurgeResult> {
  const dayAgo = new Date(now.getTime() - DAY_MS);
  const hourAgo = new Date(now.getTime() - 3600000);
  const erasedUsers = await eraseDueUsers(now, dbs);

  const [sessions, attempts, resetTokens] = await Promise.all([
    // Expired, or revoked more than a day ago.
    dbs.session
      .delete(session)
      .where(or(lt(session.expiresAt, now), and(isNotNull(session.revokedAt), lt(session.revokedAt, dayAgo))))
      .returning({ id: session.idHash }),
    dbs.auth.delete(loginAttempt).where(lt(loginAttempt.attemptedAt, dayAgo)).returning({ id: loginAttempt.id }),
    dbs.auth
      .delete(passwordResetToken)
      .where(
        and(
          lt(passwordResetToken.createdAt, hourAgo),
          or(isNotNull(passwordResetToken.usedAt), lt(passwordResetToken.expiresAt, now)),
        ),
      )
      .returning({ id: passwordResetToken.id }),
  ]);

  return { sessions: sessions.length, attempts: attempts.length, resetTokens: resetTokens.length, erasedUsers };
}
