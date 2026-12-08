/**
 * @file src/app/(app)/connections/trello/callback/page.tsx
 * @description Trello sends the student back here with the token in the URL fragment; the browser posts it on.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import type { Metadata } from "next";
import TrelloCallback from "@/components/s3/TrelloCallback";
import { requirePageSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Connecting Trello" };

export default async function TrelloCallbackPage() {
  const { csrfToken } = await requirePageSession();
  return <TrelloCallback csrfToken={csrfToken} />;
}
