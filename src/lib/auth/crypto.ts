/**
 * @file src/lib/auth/crypto.ts
 * @description Random tokens, SHA-256, constant-time compare and Argon2id password hashing.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { hash, verify } from "@node-rs/argon2";

/** 256-bit random token, base64url. */
export const randomToken = () => randomBytes(32).toString("base64url");

/** 64 lowercase hex chars; matches the char(64) hash columns. */
export const sha256Hex = (input: string) => createHash("sha256").update(input).digest("hex");

export const emailHash = (email: string) => sha256Hex(email.trim().toLowerCase());

export function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * CSRF token for a session: HMAC keyed by the (HttpOnly, secret) session token, so nothing extra is stored
 * and the token reveals nothing about the cookie.
 */
export const csrfTokenFor = (sessionToken: string) =>
  createHmac("sha256", sessionToken).update("csrf").digest("base64url");

// OWASP minimum for Argon2id. Keep in step with db/seed-demo.ts.
// @node-rs/argon2 defaults to Argon2id.
const ARGON2 = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

export const hashPassword = (plain: string) => hash(plain, ARGON2);

export async function verifyPassword(passwordHash: string, plain: string): Promise<boolean> {
  try {
    return await verify(passwordHash, plain);
  } catch {
    return false;
  }
}

let dummyHash: Promise<string> | undefined;

/** Same cost as a real verify, so an unknown email takes as long as a wrong password. */
export async function dummyVerify(plain: string): Promise<void> {
  await verifyPassword(await (dummyHash ??= hashPassword(randomToken())), plain);
}
