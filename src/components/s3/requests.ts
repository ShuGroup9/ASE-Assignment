/**
 * @file src/components/s3/requests.ts
 * @description Browser-side calls to the S3 connection endpoints (CSRF token in the x-csrf-token header).
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import { CSRF_HEADER } from "@/components/auth/session-requests";
import type { ToolProvider } from "@/db/engagement/schema";

export interface ApiResult<T = Record<string, unknown>> {
  ok: boolean;
  status: number;
  data: T & { error?: string; message?: string };
}

async function call<T = Record<string, unknown>>(method: string, url: string, csrfToken: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const response = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: { [CSRF_HEADER]: csrfToken, ...(body === undefined ? {} : { "Content-Type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as ApiResult<T>["data"];
    return { ok: response.ok, status: response.status, data };
  } catch {
    return { ok: false, status: 0, data: { error: "network_error" } as ApiResult<T>["data"] };
  }
}

const base = (provider: ToolProvider) => `/api/connections/${provider}`;

export const giveConsent = (provider: ToolProvider, csrf: string) => call("POST", `${base(provider)}/consent`, csrf);
export const listResources = (provider: ToolProvider, csrf: string) =>
  call<{ resources: { id: string; name: string }[] }>("GET", `${base(provider)}/resources`, csrf);
export const linkResource = (provider: ToolProvider, resourceId: string, teamId: number, csrf: string) =>
  call("PUT", `${base(provider)}/resources`, csrf, { resourceId, teamId });
export type SyncOutcomeView = { status: "success" | "failed" | "skipped"; added?: number; error?: string };
export const syncNow = (provider: ToolProvider, csrf: string) =>
  call<{ sync?: SyncOutcomeView }>("POST", `${base(provider)}/sync`, csrf);
export const disconnect = (provider: ToolProvider, deleteActivity: boolean, csrf: string) =>
  call("DELETE", base(provider), csrf, { deleteActivity });
export const sendTrelloToken = (token: string, state: string, csrf: string) =>
  call<{ redirectTo: string }>("POST", `${base("trello")}/callback`, csrf, { token, state });

/** Plain-English message for an error answer. */
export function errorMessage(result: ApiResult<unknown>): string {
  if (result.data.message) return result.data.message;
  switch (result.data.error) {
    case "network_error":
      return "Couldn't reach the server. Check your connection and try again.";
    case "not_signed_in":
      return "Your session has ended. Please sign in again.";
    case "too_soon":
      return "Synced very recently. Please wait a minute.";
    default:
      return "Something went wrong. Please try again.";
  }
}
