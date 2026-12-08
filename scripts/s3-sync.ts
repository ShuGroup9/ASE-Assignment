/**
 * @file scripts/s3-sync.ts
 * @description Runs one sync of every connected GitHub/Trello tool: `pnpm s3:sync` (e.g. from cron).
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 *
 * Run with the react-server condition (see package.json) so the `server-only` guard in src/ allows it.
 */
import { syncAllConnections } from "@/lib/s3/sync";

syncAllConnections("scheduled")
  .then((totals) => {
    console.log(`[s3-sync] ${JSON.stringify(totals)}`);
    process.exit(totals.failed > 0 ? 2 : 0);
  })
  .catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
