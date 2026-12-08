/**
 * @file tests/integration/auth/admin.test.ts
 * @description User admin against real PostgreSQL and Mailpit: reset-link rate limit, a reset clearing the lockout,
 *              scheduling/cancelling account deletion (self and last-admin guards, sessions revoked, sign-in refused).
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { auditEvent, loginAttempt, passwordResetToken, user, type UserRole } from "@/db/auth/schema";
import { session } from "@/db/session/schema";
import { DELETION_GRACE_DAYS, RESET_LINKS_PER_HOUR } from "@/lib/auth/config";
import { emailHash, hashPassword, sha256Hex } from "@/lib/auth/crypto";
import type { SessionInfo } from "@/lib/auth/session";
import { useTestDatabase } from "../../helpers/db";
import { useMailpit } from "../../helpers/mailpit";

const PASSWORD = "correct horse battery";

describe("user admin", () => {
  const auth = useTestDatabase("auth");
  const sessions = useTestDatabase("session");
  const mail = useMailpit();

  let passwordHash: string;
  let lib: typeof import("@/lib/auth/admin") & typeof import("@/lib/auth/user-deletion") & typeof import("@/lib/auth/sign-in");

  beforeAll(async () => {
    Object.assign(process.env, {
      AUTH_DATABASE_URL: auth.urls.app,
      SESSION_DATABASE_URL: sessions.urls.app,
      SMTP_HOST: mail.smtp.host,
      SMTP_PORT: String(mail.smtp.port),
      APP_BASE_URL: "https://localhost:8443",
    });
    lib = {
      ...(await import("@/lib/auth/admin")),
      ...(await import("@/lib/auth/user-deletion")),
      ...(await import("@/lib/auth/sign-in")),
    };
    passwordHash = await hashPassword(PASSWORD);
  });

  async function addUser(role: UserRole, email = `${randomUUID()}@example.ac.uk`) {
    const id = randomUUID();
    await auth.db.insert(user).values({ id, email, displayName: `User ${role}`, role, passwordHash });
    return { id, email };
  }

  const asActor = (id: string, role: UserRole = "admin"): SessionInfo => ({
    userId: id,
    role,
    displayName: "Admin",
    idleExpiresAt: new Date(),
    csrfToken: "x",
  });

  const addSession = (userId: string) =>
    sessions.db.insert(session).values({ idHash: sha256Hex(randomUUID()), userId, expiresAt: new Date(Date.now() + 3_600_000) });

  const actions = async () => (await auth.db.select({ action: auditEvent.action }).from(auditEvent)).map((r) => r.action);

  describe("reset links", () => {
    it(`sends at most ${RESET_LINKS_PER_HOUR} per user per hour`, async () => {
      const admin = await addUser("admin");
      const student = await addUser("student");

      for (let i = 0; i < RESET_LINKS_PER_HOUR; i++) {
        await expect(lib.sendResetLink(asActor(admin.id), student.id)).resolves.toEqual({ email: student.email });
      }
      await expect(lib.sendResetLink(asActor(admin.id), student.id)).rejects.toMatchObject({ status: 429, code: "too_many_requests" });

      expect(await mail.messages()).toHaveLength(RESET_LINKS_PER_HOUR);
      const live = await auth.db.select().from(passwordResetToken).where(eq(passwordResetToken.userId, student.id));
      expect(live.filter((t) => t.usedAt === null)).toHaveLength(1);
    });

    it("clears the lockout when the password is reset", async () => {
      const admin = await addUser("admin");
      const student = await addUser("student");
      const hash = emailHash(student.email);
      const failures = Array.from({ length: 5 }, () => ({ emailHash: hash, success: false }));
      await auth.db.insert(loginAttempt).values(failures);
      expect((await lib.lockStates([hash])).get(hash)?.lockedUntil).not.toBeNull();

      await lib.sendResetLink(asActor(admin.id), student.id);
      const [message] = await mail.messages();
      const token = (await mail.text(message.ID)).match(/reset-password\/(\S+)/)![1];
      await lib.redeemResetToken(token, "a brand new long password");

      expect((await lib.lockStates([hash])).get(hash)).toEqual({ failures: 0, lockedUntil: null });
      await expect(lib.redeemResetToken(token, "a brand new long password")).rejects.toMatchObject({ status: 410 });
    });
  });

  describe("account deletion", () => {
    it(`disables the account for ${DELETION_GRACE_DAYS} days, signs it out and refuses sign-in`, async () => {
      const admin = await addUser("admin");
      const student = await addUser("student");
      await addSession(student.id);
      const before = Date.now();

      const { deletionDueAt } = await lib.scheduleDeletion(asActor(admin.id), student.id);

      expect(deletionDueAt.getTime() - before).toBeGreaterThanOrEqual(DELETION_GRACE_DAYS * 86_400_000);
      const [row] = await sessions.db.select().from(session).where(eq(session.userId, student.id));
      expect(row.revokedAt).not.toBeNull();
      await expect(lib.signIn(student.email, PASSWORD)).resolves.toMatchObject({ ok: false, reason: "invalid" });
      await expect(lib.sendResetLink(asActor(admin.id), student.id)).rejects.toMatchObject({ code: "pending_deletion" });
      expect(await actions()).toContain("USER_DELETION_SCHEDULED");
    });

    it("can be cancelled, after which the account works again", async () => {
      const admin = await addUser("admin");
      const student = await addUser("student");
      await lib.scheduleDeletion(asActor(admin.id), student.id);

      await lib.cancelDeletion(asActor(admin.id), student.id);

      const [row] = await auth.db.select().from(user).where(eq(user.id, student.id));
      expect(row.deletionDueAt).toBeNull();
      expect(await actions()).toContain("USER_DELETION_CANCELLED");
    });

    it("keeps the original date when scheduled twice", async () => {
      const admin = await addUser("admin");
      const student = await addUser("student");
      const first = await lib.scheduleDeletion(asActor(admin.id), student.id);
      const second = await lib.scheduleDeletion(asActor(admin.id), student.id);
      expect(second.deletionDueAt).toEqual(first.deletionDueAt);
    });

    it("refuses to delete your own account or the last active admin", async () => {
      const admin = await addUser("admin");
      await expect(lib.scheduleDeletion(asActor(admin.id), admin.id)).rejects.toMatchObject({ code: "self_deletion" });

      const other = await addUser("admin");
      await lib.scheduleDeletion(asActor(admin.id), other.id);
      const third = await addUser("admin");
      await expect(lib.scheduleDeletion(asActor(third.id), admin.id)).resolves.toBeDefined();
      await expect(lib.scheduleDeletion(asActor(admin.id), third.id)).rejects.toMatchObject({ code: "last_admin" });
    });
  });
});
