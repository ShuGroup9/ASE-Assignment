/**
 * @file tests/integration/auth/purge.test.ts
 * @description purgeExpired against real PostgreSQL; only rows past each cutoff are deleted, accounts past their
 *              deletion date are erased to a tombstone, and audit_event is untouched.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { auditEvent, loginAttempt, oauthToken, passwordResetToken, user } from "@/db/auth/schema";
import { session } from "@/db/session/schema";
import { emailHash } from "@/lib/auth/crypto";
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
    const recentlyUsed = hash();
    await auth.db.insert(passwordResetToken).values([
      { userId, tokenHash: liveToken, createdBy: userId, createdAt: hoursAgo(0.25), expiresAt: hoursAgo(-0.25) },
      { userId, tokenHash: recentlyUsed, createdBy: userId, createdAt: hoursAgo(0.5), expiresAt: hoursAgo(0), usedAt: hoursAgo(0.1) },
      { userId, tokenHash: hash(), createdBy: userId, createdAt: hoursAgo(2), expiresAt: hoursAgo(1.5), usedAt: hoursAgo(1.9) },
      { userId, tokenHash: hash(), createdBy: userId, createdAt: hoursAgo(2), expiresAt: hoursAgo(1.5) },
    ]);

    await auth.db.insert(auditEvent).values({ action: "SIGN_IN", targetType: "account", outcome: "success", source: "S1", occurredAt: hoursAgo(1000) });

    expect(await purgeExpired(now, { auth: auth.db, session: sessions.db })).toEqual({
      sessions: 2,
      attempts: 1,
      resetTokens: 2,
      erasedUsers: 0,
    });

    expect((await sessions.db.select().from(session)).map((s) => s.idHash).sort()).toEqual([live, recentlyRevoked].sort());
    expect(await auth.db.select().from(loginAttempt)).toHaveLength(1);
    expect((await auth.db.select().from(passwordResetToken)).map((t) => t.tokenHash).sort()).toEqual([liveToken, recentlyUsed].sort());
    expect(await auth.db.select().from(auditEvent)).toHaveLength(1);
  });

  it("erases accounts whose deletion date has passed and keeps a tombstone", async () => {
    const leaving = randomUUID();
    const waiting = randomUUID();
    const email = "leaving@example.ac.uk";
    const passwordHash = "$argon2id$v=19$m=19456,t=2,p=1$x$y";
    await auth.db.insert(user).values([
      { id: leaving, email, displayName: "Leaving User", role: "student", passwordHash, deletionDueAt: hoursAgo(1) },
      { id: waiting, email: "waiting@example.ac.uk", displayName: "Still Here", role: "student", passwordHash, deletionDueAt: hoursAgo(-24) },
    ]);
    await auth.db.insert(loginAttempt).values({ emailHash: emailHash(email), attemptedAt: hoursAgo(0.1), success: true });
    await auth.db.insert(passwordResetToken).values({ userId: leaving, tokenHash: hash(), createdBy: leaving, createdAt: hoursAgo(0.1), expiresAt: hoursAgo(-1) });
    await auth.db.insert(oauthToken).values({ userId: leaving, provider: "github", accessTokenEnc: Buffer.from("x"), scopes: "repo" });
    await sessions.db.insert(session).values({ idHash: hash(), userId: leaving, createdAt: hoursAgo(1), expiresAt: hoursAgo(-23) });
    await auth.db.insert(auditEvent).values({ actorUserId: leaving, actorRole: "student", action: "SIGN_IN", targetType: "account", outcome: "success", source: "S1" });

    const result = await purgeExpired(now, { auth: auth.db, session: sessions.db });
    expect(result.erasedUsers).toBe(1);

    const [tombstone] = await auth.db.select().from(user).where(eq(user.id, leaving));
    expect(tombstone).toMatchObject({
      email: `deleted-${leaving}@deleted.invalid`,
      displayName: "Deleted user",
      status: "disabled",
      erasedAt: now,
    });
    expect(tombstone.passwordHash).toMatch(/^\$argon2id\$/);
    expect(await auth.db.select().from(loginAttempt)).toHaveLength(0);
    expect(await auth.db.select().from(passwordResetToken)).toHaveLength(0);
    expect(await auth.db.select().from(oauthToken)).toHaveLength(0);
    expect(await sessions.db.select().from(session)).toHaveLength(0);

    const audit = await auth.db.select().from(auditEvent);
    expect(audit.map((a) => a.action).sort()).toEqual(["SIGN_IN", "USER_ERASED"]);

    const [untouched] = await auth.db.select().from(user).where(eq(user.id, waiting));
    expect(untouched).toMatchObject({ email: "waiting@example.ac.uk", erasedAt: null });
  });
});
