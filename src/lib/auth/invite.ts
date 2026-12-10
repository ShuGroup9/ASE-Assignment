/**
 * @file src/lib/auth/invite.ts
 * @description Account creation by invitation: an admin (or cli) creates the account,
 *              and the person gets a single-use link to set their own password.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { db } from "@/db/client";
import { isUniqueViolation } from "@/db/errors";
import { passwordResetToken, user, userRole, type UserRole } from "@/db/auth/schema";
import { ROLE_LABELS } from "@/components/auth/roles";
import { getEnv } from "@/lib/env";
import { sendMail } from "@/lib/mailer";
import { record, type AuditActor } from "./audit";
import { INVITE_TOKEN_TTL_MS } from "./config";
import { hashPassword, randomToken, sha256Hex } from "./crypto";
import { HttpError } from "./http";

export const MAX_DISPLAY_NAME_LENGTH = 100;

/** What an admin fills in. Emails are stored lowercase. */
export const inviteInput = z.object({
  email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
  displayName: z.string().trim().min(1).max(MAX_DISPLAY_NAME_LENGTH),
  role: z.enum(userRole.enumValues),
});

export type InviteInput = z.input<typeof inviteInput>;

export interface InviteResult {
  id: string;
  email: string;
  /** False when the account was created but the email could not be sent; send a reset link to retry. */
  mailed: boolean;
  /** The set-password link. Only for the server-side CLI; route handlers must never return it. */
  link: string;
}

/**
 * Create an active account and email a set-password link (valid INVITE_TOKEN_TTL_MS, single use).
 */
export async function inviteUser(raw: InviteInput, actor: AuditActor | null, now = new Date()): Promise<InviteResult> {
  const input = inviteInput.parse(raw);
  const id = randomUUID();

  const passwordHash = await hashPassword(randomToken());
  try {
    await db("auth").insert(user).values({
      id,
      email: input.email,
      displayName: input.displayName,
      role: input.role,
      status: "active",
      passwordHash,
      createdAt: now,
    });
  } catch (err) {
    if (isUniqueViolation(err)) throw new HttpError(409, "email_taken", "An account with that email address already exists.");
    throw err;
  }

  const token = randomToken();
  const expiresAt = new Date(now.getTime() + INVITE_TOKEN_TTL_MS);
  await db("auth").insert(passwordResetToken).values({
    userId: id,
    tokenHash: sha256Hex(token),
    // The first admin invites themselves.
    createdBy: actor?.userId ?? id,
    createdAt: now,
    expiresAt,
  });
  await record({ action: "USER_INVITED", targetType: "user", targetId: `${id} ${input.role}`, outcome: "success" }, actor);

  const link = new URL(`/reset-password/${token}?welcome=1`, getEnv().APP_BASE_URL).toString();
  let mailed = true;
  try {
    await sendMail({ to: input.email, ...inviteEmail(input.displayName, input.role, link) });
  } catch (err) {
    mailed = false;
    console.error("[invite] could not send the invite email:", err instanceof Error ? err.message : err);
  }
  return { id, email: input.email, mailed, link };
}

function inviteEmail(displayName: string, role: UserRole, link: string) {
  const hours = INVITE_TOKEN_TTL_MS / 3600000;
  return {
    subject: "You have been invited to EngageTrack 2.0",
    text:
      `Hello ${displayName},\n\n` +
      `An account has been created for you on EngageTrack 2.0 as a ${ROLE_LABELS[role].toLowerCase()}.\n\n` +
      `Choose your password here to activate it:\n\n${link}\n\n` +
      `The link works once and expires in ${hours} hours. If it has expired, ask an administrator to send you a new one.\n` +
      `If you did not expect this email, you can ignore it.\n`,
  };
}
