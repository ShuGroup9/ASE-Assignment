/**
 * @file scripts/purge-expired.ts
 * @description Runs the auth purge once `pnpm auth:purge`.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 *
 * Run with the react-server condition (see package.json) so the `server-only` guard in src/ allows it.
 */
import { purgeExpired } from "@/lib/auth/purge-expired";

purgeExpired()
  .then((result) => {
    console.log(
      `[purge-expired] deleted ${result.sessions} sessions, ${result.attempts} login attempts, ` +
        `${result.resetTokens} reset tokens; erased ${result.erasedUsers} accounts`,
    );
    process.exit(0);
  })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
