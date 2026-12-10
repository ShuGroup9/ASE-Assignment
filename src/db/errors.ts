/**
 * PostgreSQL error checks. Drizzle wraps driver errors (DrizzleQueryError),
 * the SQLSTATE code is on the error itself (plain `pg`).
 */

const sqlState = (err: unknown): string | undefined => {
  for (let e: unknown = err, depth = 0; e && typeof e === "object" && depth < 3; e = (e as { cause?: unknown }).cause, depth++) {
    const code = (e as { code?: unknown }).code;
    if (typeof code === "string") return code;
  }
  return undefined;
};

/** A UNIQUE constraint was violated (SQLSTATE 23505). */
export const isUniqueViolation = (err: unknown): boolean => sqlState(err) === "23505";
