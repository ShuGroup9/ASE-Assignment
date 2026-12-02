/**
 * @file tests/integration/auth/purge.test.ts
 * @description purgeExpired against real PostgreSQL; only rows past each cutoff are deleted and audit_event is untouched.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { auditEvent, loginAttempt, passwordResetToken, user } from "@/db/auth/schema";
import { session } from "@/db/session/schema";
import { purgeExpired } from "@/lib/auth/purge-expired";
import { useTestDatabase } from "../../helpers/db";

const hash = () => createHash("sha256").update(randomBytes(32)).digest("hex");
const now = new Date("2026-10-22T12:00:00Z");
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3_600_000);

describe("purgeExpired", () => {
  const auth = useTestDatabase("auth");
  const sessions = useTestDatabase("session");

  it("deletes only expired sessions, old attempts and dead reset tokens", async () => {
    const userId = randomUUID();
    await auth.db.insert(user).values({
      id: userId,
      email: "j.smith@example.ac.uk",
      displayName: "Joe Smith",
      role: "student",
      passwordHash: "$argon2id$v=19$m=19456,t=2,p=1$x$y",
    });

    const live = hash();
    const recentlyRevoked = hash();
    await sessions.db.insert(session).values([
      { idHash: live, userId, createdAt: hoursAgo(1), expiresAt: hoursAgo(-23) },
      { idHash: recentlyRevoked, userId, createdAt: hoursAgo(2), expiresAt: hoursAgo(-22), revokedAt: hoursAgo(1) },
      { idHash: hash(), userId, createdAt: hoursAgo(30), expiresAt: hoursAgo(6) }, // expired
      { idHash: hash(), userId, createdAt: hoursAgo(26), expiresAt: hoursAgo(-1), revokedAt: hoursAgo(25) }, // revoked > 1 day
    ]);

    await auth.db.insert(loginAttempt).values([
      { emailHash: hash(), attemptedAt: hoursAgo(23), success: false },
      { emailHash: hash(), attemptedAt: hoursAgo(25), success: false },
    ]);

    const liveToken = hash();
    await auth.db.insert(passwordResetToken).values([
      { userId, tokenHash: liveToken, createdBy: userId, expiresAt: hoursAgo(-0.25) },
      { userId, tokenHash: hash(), createdBy: userId, expiresAt: hoursAgo(-0.25), usedAt: hoursAgo(0.1) },
      { userId, tokenHash: hash(), createdBy: userId, expiresAt: hoursAgo(1) },
    ]);

    await auth.db.insert(auditEvent).values({ action: "SIGN_IN", targetType: "account", outcome: "success", source: "S1", occurredAt: hoursAgo(1000) });

    expect(await purgeExpired(now, { auth: auth.db, session: sessions.db })).toEqual({ sessions: 2, attempts: 1, resetTokens: 2 });

    expect((await sessions.db.select().from(session)).map((s) => s.idHash).sort()).toEqual([live, recentlyRevoked].sort());
    expect(await auth.db.select().from(loginAttempt)).toHaveLength(1);
    expect((await auth.db.select().from(passwordResetToken)).map((t) => t.tokenHash)).toEqual([liveToken]);
    expect(await auth.db.select().from(auditEvent)).toHaveLength(1);
  });
});
