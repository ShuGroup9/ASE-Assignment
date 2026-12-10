/**
 * @file src/lib/auth/token-vault.ts
 * @description Encrypted storage for GitHub/Trello OAuth tokens (AES-256-GCM); only ciphertext reaches auth_db.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import "server-only";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db } from "@/db/client";
import { oauthToken, type OAuthProvider } from "@/db/auth/schema";
import { getEnv } from "@/lib/env";

export interface OAuthTokens {
  accessToken: string;
  refreshToken?: string | null;
  scopes: string[];
  expiresAt?: Date | null;
}

const IV_BYTES = 12;
const TAG_BYTES = 16;

/** Blob layout: [12-byte IV][16-byte auth tag][ciphertext]. A new random IV every time. */
export function encrypt(plain: string, key: Buffer, aad: string): Buffer {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(Buffer.from(aad));
  const body = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]);
}

/** Throws if the blob was changed, the key is wrong, or it belongs to another row/field (AAD mismatch). */
export function decrypt(blob: Buffer, key: Buffer, aad: string): string {
  const decipher = createDecipheriv("aes-256-gcm", key, blob.subarray(0, IV_BYTES)).setAAD(Buffer.from(aad));
  decipher.setAuthTag(blob.subarray(IV_BYTES, IV_BYTES + TAG_BYTES));
  return Buffer.concat([decipher.update(blob.subarray(IV_BYTES + TAG_BYTES)), decipher.final()]).toString("utf8");
}

const vaultKey = () => Buffer.from(getEnv().TOKEN_VAULT_KEY!, "base64");

// Bound to the row and field, so a ciphertext copied to another user, provider or column won't decrypt.
const aad = (userId: string, provider: OAuthProvider, field: "access" | "refresh") => `${userId}|${provider}|${field}`;

export const tokenVault = {
  /** Store (or replace) a user's tokens for a provider. */
  async put(userId: string, provider: OAuthProvider, tokens: OAuthTokens): Promise<void> {
    const key = vaultKey();
    const row = {
      accessTokenEnc: encrypt(tokens.accessToken, key, aad(userId, provider, "access")),
      refreshTokenEnc: tokens.refreshToken ? encrypt(tokens.refreshToken, key, aad(userId, provider, "refresh")) : null,
      scopes: tokens.scopes.join(" "),
      expiresAt: tokens.expiresAt ?? null,
    };
    await db("auth")
      .insert(oauthToken)
      .values({ userId, provider, ...row })
      .onConflictDoUpdate({ target: [oauthToken.userId, oauthToken.provider], set: row });
  },

  async get(userId: string, provider: OAuthProvider): Promise<OAuthTokens | null> {
    const [row] = await db("auth")
      .select()
      .from(oauthToken)
      .where(and(eq(oauthToken.userId, userId), eq(oauthToken.provider, provider)));
    if (!row) return null;
    const key = vaultKey();
    return {
      accessToken: decrypt(row.accessTokenEnc, key, aad(userId, provider, "access")),
      refreshToken: row.refreshTokenEnc ? decrypt(row.refreshTokenEnc, key, aad(userId, provider, "refresh")) : null,
      scopes: row.scopes ? row.scopes.split(" ") : [],
      expiresAt: row.expiresAt,
    };
  },

  async delete(userId: string, provider: OAuthProvider): Promise<void> {
    await db("auth").delete(oauthToken).where(and(eq(oauthToken.userId, userId), eq(oauthToken.provider, provider)));
  },
};
