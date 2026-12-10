/**
 * @file tests/integration/auth/invite.test.ts
 * @description Integration tests for inviting users by email (PostgreSQL + Mailpit).
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { auditEvent, passwordResetToken, user } from "@/db/auth/schema";
import { INVITE_TOKEN_TTL_MS } from "@/lib/auth/config";
import { hashPassword, verifyPassword } from "@/lib/auth/crypto";
import type { SessionInfo } from "@/lib/auth/session";
import { useTestDatabase } from "../../helpers/db";
import { useMailpit } from "../../helpers/mailpit";

const NEW_PASSWORD = "a brand new passphrase";

describe("account invites", () => {
  const auth = useTestDatabase("auth");
  const sessions = useTestDatabase("session");
  const mail = useMailpit();

  let lib: typeof import("@/lib/auth/invite") & typeof import("@/lib/auth/admin");

  beforeAll(async () => {
    Object.assign(process.env, {
      AUTH_DATABASE_URL: auth.urls.app,
      SESSION_DATABASE_URL: sessions.urls.app,
      SMTP_HOST: mail.smtp.host,
      SMTP_PORT: String(mail.smtp.port),
      APP_BASE_URL: "https://demo.example.test",
    });
    lib = { ...(await import("@/lib/auth/invite")), ...(await import("@/lib/auth/admin")) };
  });

  async function addAdmin(): Promise<SessionInfo> {
    const id = randomUUID();
    await auth.db.insert(user).values({
      id,
      email: `${id}@example.ac.uk`,
      displayName: "Admin",
      role: "admin",
      passwordHash: await hashPassword("admin password 1"),
    });
    return { userId: id, role: "admin", displayName: "Admin", idleExpiresAt: new Date(), csrfToken: "x" };
  }

  /** The token from the link in the (only) email sent. */
  async function emailedToken(): Promise<{ token: string; link: string; to: string; subject: string }> {
    const [message] = await mail.messages();
    const body = await mail.text(message.ID);
    const link = body.match(/https:\/\/\S+/)![0];
    return { token: new URL(link).pathname.split("/").pop()!, link, to: message.To[0].Address, subject: message.Subject };
  }

  it("creates the account and emails a single-use set-password link", async () => {
    const admin = await addAdmin();
    const now = new Date();

    const result = await lib.inviteUser({ email: "  New.Student@Example.AC.UK ", displayName: " New Student ", role: "student" }, admin, now);
    expect(result).toMatchObject({ email: "new.student@example.ac.uk", mailed: true });

    const [created] = await auth.db.select().from(user).where(eq(user.id, result.id));
    expect(created).toMatchObject({ email: "new.student@example.ac.uk", displayName: "New Student", role: "student", status: "active" });

    const [token] = await auth.db.select().from(passwordResetToken).where(eq(passwordResetToken.userId, result.id));
    expect(token.createdBy).toBe(admin.userId);
    expect(token.expiresAt.getTime() - now.getTime()).toBe(INVITE_TOKEN_TTL_MS);

    const email = await emailedToken();
    expect(email.to).toBe("new.student@example.ac.uk");
    expect(email.subject).toMatch(/invited/i);
    expect(email.link).toMatch(/^https:\/\/demo\.example\.test\/reset-password\/[\w-]+\?welcome=1$/);
    expect(email.link).toBe(result.link);

    // Usable once: it sets the password, then it's spent.
    await lib.redeemResetToken(email.token, NEW_PASSWORD);
    const [updated] = await auth.db.select().from(user).where(eq(user.id, result.id));
    expect(await verifyPassword(updated.passwordHash, NEW_PASSWORD)).toBe(true);
    await expect(lib.redeemResetToken(email.token, "another passphrase")).rejects.toMatchObject({ status: 410 });

    const actions = (await auth.db.select({ action: auditEvent.action }).from(auditEvent)).map((r) => r.action);
    expect(actions).toEqual(expect.arrayContaining(["USER_INVITED", "PASSWORD_RESET"]));
  });

  it("can't be signed in to before the link is used", async () => {
    const admin = await addAdmin();
    const { id } = await lib.inviteUser({ email: "someone@example.ac.uk", displayName: "Someone", role: "supervisor" }, admin);
    const [created] = await auth.db.select().from(user).where(eq(user.id, id));
    expect(created.passwordHash).toMatch(/^\$argon2id\$/);
    for (const guess of ["", "password", "someone@example.ac.uk"]) {
      expect(await verifyPassword(created.passwordHash, guess)).toBe(false);
    }
  });

  it("refuses an email that already has an account, whatever its case", async () => {
    const admin = await addAdmin();
    await lib.inviteUser({ email: "dup@example.ac.uk", displayName: "One", role: "student" }, admin);
    await expect(lib.inviteUser({ email: "DUP@example.ac.uk", displayName: "Two", role: "student" }, admin)).rejects.toMatchObject({
      status: 409,
      code: "email_taken",
    });
    expect(await auth.db.select().from(user).where(eq(user.email, "dup@example.ac.uk"))).toHaveLength(1);
  });

  it("rejects an invalid email or a blank name", async () => {
    const admin = await addAdmin();
    await expect(lib.inviteUser({ email: "not-an-email", displayName: "X", role: "student" }, admin)).rejects.toThrow();
    await expect(lib.inviteUser({ email: "ok@example.ac.uk", displayName: "   ", role: "student" }, admin)).rejects.toThrow();
    expect(await mail.messages()).toHaveLength(0);
  });

  it("lets the first admin be created from the command line (no actor)", async () => {
    const { id } = await lib.inviteUser({ email: "first.admin@example.ac.uk", displayName: "First Admin", role: "admin" }, null);
    const [token] = await auth.db.select().from(passwordResetToken).where(eq(passwordResetToken.userId, id));
    expect(token.createdBy).toBe(id);
    const [entry] = await auth.db.select().from(auditEvent).where(eq(auditEvent.action, "USER_INVITED"));
    expect(entry.actorUserId).toBeNull();
  });
});
