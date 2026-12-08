/**
 * Runs once when the server boots. Validates env so a misconfigured deploy
 * refuses to START (the process exits and the deploy fails visibly).
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { loadEnv } = await import("./lib/env");
    let env;
    try {
      env = loadEnv();
    } catch (err) {
      console.error(err instanceof Error ? err.message : err);
      process.exit(1);
    }
    // S3: GitHub/Trello sync on a timer inside the server (see src/lib/s3/scheduler.ts).
    if (env.S3_SYNC_INTERVAL_MINUTES) {
      const { startSyncScheduler } = await import("./lib/s3/scheduler");
      startSyncScheduler(env.S3_SYNC_INTERVAL_MINUTES);
    }
  }
}
