/**
 * @file src/proxy.ts
 * @description Proxy for handling requests; sets the Content-Security-Policy and checks the session and role
 *              for every page request (pages only: API routes check for themselves and answer 401/403 JSON).
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { type NextRequest, NextResponse } from "next/server";
import { record } from "@/lib/auth/audit";
import { homeFor, isPublicPath, rolesForPath, SESSION_COOKIE } from "@/lib/auth/config";
import { validateSessionToken } from "@/lib/auth/session";
import { getEnv } from "@/lib/env";

// APP_BASE_URL, not request.url: behind the reverse proxy request.url can hold the address the server
// listens on (0.0.0.0:3000), which the browser can't open.
const redirectTo = (path: string) => NextResponse.redirect(new URL(path, getEnv().APP_BASE_URL));

/**
 * Per-request Content-Security-Policy.
 * Checked by the OWASP ZAP baseline in .github/workflows/security.yml.
 */
export async function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const isDev = process.env.NODE_ENV === "development";

  const csp = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${isDev ? " 'unsafe-eval'" : ""}`,
    isDev ? "style-src 'self' 'unsafe-inline'" : `style-src 'self' 'nonce-${nonce}'`,
    "img-src 'self' blob: data:",
    "font-src 'self'",
    "connect-src 'self'",
    "object-src 'none'",
    "worker-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(isDev ? [] : ["upgrade-insecure-requests"]),
  ].join("; ");

  const { pathname } = request.nextUrl;
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  // Always overwritten here, so pages can trust it (requirePageSession reads it).
  requestHeaders.set("x-pathname", pathname);
  requestHeaders.set("Content-Security-Policy", csp);

  const response = await checkAccess(request, pathname) ?? NextResponse.next({ request: { headers: requestHeaders } });
  response.headers.set("Content-Security-Policy", csp);
  return response;
}

/** A redirect when the request may not see this page; undefined to let it through. */
async function checkAccess(request: NextRequest, pathname: string): Promise<NextResponse | undefined> {
  if (isPublicPath(pathname)) return undefined;

  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await validateSessionToken(token, true) : null;
  if (!session) {
    const response = redirectTo("/sign-in");
    if (token) response.cookies.delete({ name: SESSION_COOKIE, path: "/", secure: true, httpOnly: true, sameSite: "lax" });
    return response;
  }

  if (!rolesForPath(pathname).includes(session.role)) {
    await record({ action: "ACCESS", targetType: "page", targetId: pathname, outcome: "denied" }, session);
    return redirectTo(homeFor(session.role));
  }
  return undefined;
}

export const config = {
  matcher: [
    // Skips API routes, static files, image optimisation and the favicon.
    "/((?!api/|_next/static/|_next/image|favicon.ico$).*)",
  ],
};
