/**
 * @file src/lib/s3/scheduler.ts
 * @description In-process scheduled sync, started from src/instrumentation.ts when S3_SYNC_INTERVAL_MINUTES
 *              is set. For several app servers, leave it unset and run `pnpm s3:sync` from cron instead.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import "server-only";
import { syncAllConnections } from "./sync";

const KEY = Symbol.for("engagetrack.s3.scheduler");
type Holder = { [KEY]?: { timer: NodeJS.Timeout; busy: boolean } };

export function startSyncScheduler(intervalMinutes: number): void {
  const holder = globalThis as Holder;
  if (holder[KEY]) return; // Dev hot reload runs register() again.

  const state = { busy: false, timer: undefined as unknown as NodeJS.Timeout };
  const tick = async () => {
    if (state.busy) return;
    state.busy = true;
    try {
      const totals = await syncAllConnections("scheduled");
      if (totals.connections > 0) console.log(`[s3-sync] ${JSON.stringify(totals)}`);
    } catch (err) {
      console.error("[s3-sync] scheduled sync failed:", err instanceof Error ? err.message : err);
    } finally {
      state.busy = false;
    }
  };
  state.timer = setInterval(tick, intervalMinutes * 60000);
  state.timer.unref();
  holder[KEY] = state;
  console.log(`[s3-sync] scheduled every ${intervalMinutes} minutes`);
}
