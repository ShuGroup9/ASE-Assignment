/**
 * @file tests/unit/auth/token-vault.test.ts
 * @description AES-256-GCM helpers behind the token vault: round trip, fresh IVs, tamper/key/AAD checks.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decrypt, encrypt } from "@/lib/auth/token-vault";

const key = randomBytes(32);
const aad = "user-1|github|access";

describe("token vault encryption", () => {
  it("round-trips a token", () => {
    expect(decrypt(encrypt("gho_secret", key, aad), key, aad)).toBe("gho_secret");
  });

  it("never produces the same ciphertext twice and never contains the plaintext", () => {
    const a = encrypt("gho_secret", key, aad);
    const b = encrypt("gho_secret", key, aad);
    expect(a.equals(b)).toBe(false);
    expect(a.subarray(0, 12).equals(b.subarray(0, 12))).toBe(false);
    expect(a.toString("utf8")).not.toContain("gho_secret");
  });

  it("rejects a changed byte", () => {
    const blob = encrypt("gho_secret", key, aad);
    blob[blob.length - 1] ^= 1;
    expect(() => decrypt(blob, key, aad)).toThrow();
  });

  it("rejects the wrong key", () => {
    expect(() => decrypt(encrypt("gho_secret", key, aad), randomBytes(32), aad)).toThrow();
  });

  it("rejects a ciphertext moved to another user, provider or field", () => {
    const blob = encrypt("gho_secret", key, aad);
    for (const other of ["user-2|github|access", "user-1|trello|access", "user-1|github|refresh"]) {
      expect(() => decrypt(blob, key, other)).toThrow();
    }
  });
});
