/**
 * @file src/lib/auth/lockout.ts
 * @description Pure lockout rule: 5 failures since the last success, if within 15 minutes, lock the account
 *              until the oldest of those failures is 15 minutes old.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { LOCKOUT_MAX_FAILURES, LOCKOUT_WINDOW_MS } from "./config";

export interface Attempt {
  attemptedAt: Date;
  success: boolean;
}

export interface LockState {
  /** Failures that count towards the lock. */
  failures: number;
  /** Set while locked. */
  lockedUntil: Date | null;
}

/** `attempts` may be in any order and may include rows outside the window. */
export function lockState(attempts: Attempt[], now: Date): LockState {
  const windowStart = now.getTime() - LOCKOUT_WINDOW_MS;
  const sorted = attempts
    .filter((a) => a.attemptedAt.getTime() > windowStart && a.attemptedAt <= now)
    .sort((a, b) => b.attemptedAt.getTime() - a.attemptedAt.getTime());

  const lastSuccess = sorted.findIndex((a) => a.success);
  const counted = (lastSuccess === -1 ? sorted : sorted.slice(0, lastSuccess)).slice(0, LOCKOUT_MAX_FAILURES);

  if (counted.length < LOCKOUT_MAX_FAILURES) return { failures: counted.length, lockedUntil: null };
  const oldest = counted[counted.length - 1].attemptedAt.getTime();
  return { failures: counted.length, lockedUntil: new Date(oldest + LOCKOUT_WINDOW_MS) };
}
