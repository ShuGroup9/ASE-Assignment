/**
 * @file tests/unit/auth/lockout.test.ts
 * @description Lockout rule; 5 failures since the last success within 15 minutes lock the account.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { describe, expect, it } from "vitest";
import { lockState, type Attempt } from "@/lib/auth/lockout";

const now = new Date("2026-10-22T14:00:00Z");
const ago = (minutes: number, success = false): Attempt => ({
  attemptedAt: new Date(now.getTime() - minutes * 60000),
  success,
});

describe("lockState", () => {
  it("is unlocked with fewer than 5 failures", () => {
    expect(lockState([ago(1), ago(2), ago(3), ago(4)], now)).toEqual({ failures: 4, lockedUntil: null });
  });

  it("locks on the 5th failure until the oldest counted one is 15 minutes old", () => {
    const state = lockState([ago(1), ago(2), ago(3), ago(4), ago(10)], now);
    expect(state.lockedUntil).toEqual(new Date(now.getTime() + 5 * 60000));
  });

  it("ignores failures older than 15 minutes (14:59 counts, 15:01 doesn't)", () => {
    expect(lockState([ago(1), ago(2), ago(3), ago(4), ago(14.98)], now).lockedUntil).not.toBeNull();
    expect(lockState([ago(1), ago(2), ago(3), ago(4), ago(15.02)], now).lockedUntil).toBeNull();
  });

  it("resets the count after a successful sign-in", () => {
    expect(lockState([ago(1), ago(2), ago(3, true), ago(4), ago(5), ago(6)], now)).toEqual({
      failures: 2,
      lockedUntil: null,
    });
  });
});
