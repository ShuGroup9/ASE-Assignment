/**
 * @file src/lib/s3/http.ts
 * @description Route-handler helpers for S3: the provider path segment and the OAuth state cookie.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import "server-only";
import { cookies } from "next/headers";
import type { ToolProvider } from "@/db/engagement/schema";
import { HttpError } from "@/lib/auth/http";
import { randomToken, safeEqual } from "@/lib/auth/crypto";
import { getEnv } from "@/lib/env";
import { isToolProvider } from "./providers";

export const OAUTH_STATE_COOKIE = "__Host-et_oauth_state";
const STATE_TTL_S = 600;

export function providerFrom(value: string): ToolProvider {
  if (!isToolProvider(value)) throw new HttpError(404, "not_found");
  return value;
}

/**
 * Absolute URL on the public site.
 */
export function appUrl(path: string): URL {
  return new URL(path, getEnv().APP_BASE_URL);
}

/** Where each tool sends the student back to. Trello's token is in the URL fragment, so it goes to a page. */
export function returnUrlFor(provider: ToolProvider): string {
  const base = getEnv().APP_BASE_URL.replace(/\/$/, "");
  return provider === "github" ? `${base}/api/connections/github/callback` : `${base}/connections/trello/callback`;
}

/** New random state, remembered in a short-lived HttpOnly cookie (CSRF protection for the OAuth round trip). */
export async function issueOAuthState(provider: ToolProvider): Promise<string> {
  const state = randomToken();
  (await cookies()).set(OAUTH_STATE_COOKIE, `${provider}.${state}`, {
    httpOnly: true,
    secure: true,
    // Lax: the cookie must come back on the top-level redirect from GitHub/Trello.
    sameSite: "lax",
    path: "/",
    maxAge: STATE_TTL_S,
  });
  return state;
}

/** Checks and clears the state cookie. One use only. */
export async function consumeOAuthState(provider: ToolProvider, state: string | null | undefined): Promise<void> {
  const jar = await cookies();
  const expected = jar.get(OAUTH_STATE_COOKIE)?.value;
  jar.delete({ name: OAUTH_STATE_COOKIE, path: "/", secure: true, httpOnly: true, sameSite: "lax" });
  if (!state || !expected || !safeEqual(expected, `${provider}.${state}`)) {
    throw new HttpError(400, "invalid_state", "The connection request expired or didn't match. Please try again.");
  }
}
