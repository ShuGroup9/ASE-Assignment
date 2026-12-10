/**
 * @file tests/unit/auth/crypto.test.ts
 * @description Token, hash, CSRF and password helpers.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { describe, expect, it } from "vitest";
import {
  csrfTokenFor,
  emailHash,
  hashPassword,
  randomToken,
  safeEqual,
  sha256Hex,
  verifyPassword,
} from "@/lib/auth/crypto";

describe("auth crypto", () => {
  it("makes 256-bit base64url tokens that differ every time", () => {
    const a = randomToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomToken()).not.toBe(a);
  });

  it("hashes with SHA-256 and normalises emails", () => {
    expect(sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(emailHash("  A.John@Example.ac.uk ")).toBe(sha256Hex("a.john@example.ac.uk"));
  });

  it("compares in constant time, false on length mismatch", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });

  it("derives a per-session CSRF token that doesn't reveal the session token", () => {
    const token = randomToken();
    expect(csrfTokenFor(token)).toBe(csrfTokenFor(token));
    expect(csrfTokenFor(token)).not.toBe(csrfTokenFor(randomToken()));
    expect(csrfTokenFor(token)).not.toContain(token);
  });

  it("hashes passwords with salted Argon2id", async () => {
    const [a, b] = await Promise.all([hashPassword("purple elephant"), hashPassword("purple elephant")]);
    expect(a).toMatch(/^\$argon2id\$/);
    expect(a).not.toBe(b);
    expect(await verifyPassword(a, "purple elephant")).toBe(true);
    expect(await verifyPassword(a, "wrong")).toBe(false);
    expect(await verifyPassword("not-a-hash", "x")).toBe(false);
  });
});
