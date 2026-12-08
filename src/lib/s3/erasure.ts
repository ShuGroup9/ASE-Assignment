/**
 * @file src/lib/s3/erasure.ts
 * @description Erase everything S3 holds about a user in engagement_db (activity, connections and their sync
 *              history, consents). Called by S1's account erasure (src/lib/auth/user-deletion.ts); the OAuth
 *              tokens in auth_db are deleted there.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import "server-only";
import { eq } from "drizzle-orm";
import type { Database } from "@/db/client";
import { activityEvent, toolConnection, toolConsent } from "@/db/engagement/schema";

export async function eraseToolData(userId: string, engagement: Database<"engagement">): Promise<void> {
  await engagement.transaction(async (tx) => {
    await tx.delete(activityEvent).where(eq(activityEvent.studentId, userId));
    // sync_run rows go with their connection (ON DELETE CASCADE).
    await tx.delete(toolConnection).where(eq(toolConnection.userId, userId));
    await tx.delete(toolConsent).where(eq(toolConsent.userId, userId));
  });
}
