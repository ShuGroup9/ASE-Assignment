/**
 * @file src/lib/auth/session.ts
 * @description Sessions and access checks; manages the session cookie, idle/absolute timeouts, CSRF,
 *              validateSessionToken, requireSession / requireRole and requirePageSession.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import "server-only";
import { cache } from "react";
import { and, eq, isNull } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { forbidden, redirect } from "next/navigation";
import { db } from "@/db/client";
import { user, type UserRole } from "@/db/auth/schema";
import { session } from "@/db/session/schema";
import { record } from "./audit";
import {
  ABSOLUTE_TIMEOUT_MS,
  CSRF_HEADER,
  IDLE_TIMEOUT_MS,
  rolesForPath,
  SESSION_COOKIE,
  TOUCH_THROTTLE_MS,
} from "./config";
import { csrfTokenFor, randomToken, safeEqual, sha256Hex } from "./crypto";
import { forbiddenError, HttpError, notSignedInError } from "./http";

/** What the rest of the app gets. Small by design. */
export interface SessionInfo {
  userId: string;
  role: UserRole;
  displayName: string;
  idleExpiresAt: Date;
  /** Send back in the x-csrf-token header on state-changing requests. */
  csrfToken: string;
}

/* Cookie Management */

export async function readSessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

async function setSessionCookie(token: string) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: ABSOLUTE_TIMEOUT_MS / 1000,
  });
}

export async function clearSessionCookie() {
  (await cookies()).delete({ name: SESSION_COOKIE, path: "/", secure: true, httpOnly: true, sameSite: "lax" });
}

export async function createSession(userId: string, now = new Date()): Promise<void> {
  const token = randomToken();
  await db("session")
    .insert(session)
    .values({
      idHash: sha256Hex(token),
      userId,
      createdAt: now,
      lastSeenAt: now,
      expiresAt: new Date(now.getTime() + ABSOLUTE_TIMEOUT_MS),
    });
  await setSessionCookie(token);
}

export async function revokeSession(token: string, now = new Date()): Promise<string | null> {
  const [row] = await db("session")
    .update(session)
    .set({ revokedAt: now })
    .where(and(eq(session.idHash, sha256Hex(token)), isNull(session.revokedAt)))
    .returning({ userId: session.userId });
  return row?.userId ?? null;
}

/** Role change or password reset: sign the user out everywhere. */
export async function revokeAllSessions(userId: string, now = new Date()): Promise<void> {
  await db("session")
    .update(session)
    .set({ revokedAt: now })
    .where(and(eq(session.userId, userId), isNull(session.revokedAt)));
}

/**
 * Resolve a session token to a signed-in user, enforcing the idle and absolute timeouts.
 * `touch` counts this request as activity (pushes the idle timeout back).
 */
export async function validateSessionToken(token: string, touch: boolean, now = new Date()): Promise<SessionInfo | null> {
  const idHash = sha256Hex(token);

  const [row] = await db("session")
    .select()
    .from(session)
    .where(and(eq(session.idHash, idHash), isNull(session.revokedAt)));
  if (!row) return null;

  // Role and status come from the user row, so a role change applies on the next request.
  const [account] = await db("auth")
    .select({
      id: user.id,
      role: user.role,
      status: user.status,
      displayName: user.displayName,
      deletionDueAt: user.deletionDueAt,
    })
    .from(user)
    .where(eq(user.id, row.userId));
  if (!account || account.status !== "active" || account.deletionDueAt) {
    await revokeSession(token, now);
    return null;
  }

  const idleExpiresAt = new Date(row.lastSeenAt.getTime() + IDLE_TIMEOUT_MS[account.role]);
  if (now >= idleExpiresAt || now >= row.expiresAt) {
    if (await revokeSession(token, now)) {
      await record({ action: "SESSION_EXPIRED", targetType: "session", outcome: "success" }, { userId: account.id, role: account.role });
    }
    return null;
  }

  let lastSeen = row.lastSeenAt;
  if (touch && now.getTime() - lastSeen.getTime() >= TOUCH_THROTTLE_MS) {
    await db("session").update(session).set({ lastSeenAt: now }).where(eq(session.idHash, idHash));
    lastSeen = now;
  }

  return {
    userId: account.id,
    role: account.role,
    displayName: account.displayName,
    idleExpiresAt: new Date(lastSeen.getTime() + IDLE_TIMEOUT_MS[account.role]),
    csrfToken: csrfTokenFor(token),
  };
}

async function loadSession(touch: boolean): Promise<SessionInfo | null> {
  const token = await readSessionToken();
  return token ? validateSessionToken(token, touch) : null;
}

/** The current session. Cached, so one lookup per request. */
export const getSession = cache(() => loadSession(true));

/** Like getSession but not counted as activity; for polling. */
export const peekSession = () => loadSession(false);

/* Route handlers */

export async function requireSession(): Promise<SessionInfo> {
  const s = await getSession();
  if (!s) throw notSignedInError();
  return s;
}

/** 401 when signed out; 403 (audited) when signed in with another role. */
export async function requireRole(roles: UserRole[], target: string): Promise<SessionInfo> {
  const s = await requireSession();
  if (!roles.includes(s.role)) {
    await record({ action: "ACCESS", targetType: "route", targetId: target, outcome: "denied" }, s);
    throw forbiddenError();
  }
  return s;
}

/** The request must come from our own pages. */
export async function assertSameOrigin(req: Request, actor?: SessionInfo | null): Promise<void> {
  const origin = req.headers.get("origin");
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  let ok = false;
  try {
    ok = !!origin && !!host && new URL(origin).host === host;
  } catch {
    ok = false;
  }
  if (!ok) await rejectCsrf(req, actor);
}

/** Same-origin check plus the session's CSRF token in the x-csrf-token header. Call before any write. */
export async function assertCsrf(req: Request, s: SessionInfo): Promise<void> {
  await assertSameOrigin(req, s);
  if (!safeEqual(req.headers.get(CSRF_HEADER) ?? "", s.csrfToken)) await rejectCsrf(req, s);
}

async function rejectCsrf(req: Request, actor?: SessionInfo | null): Promise<never> {
  const path = new URL(req.url).pathname;
  await record({ action: "CSRF_REJECTED", targetType: "route", targetId: path, outcome: "denied" }, actor);
  throw new HttpError(403, "forbidden");
}

/* Pages and layouts */

export async function requirePageSession(): Promise<SessionInfo> {
  const s = await getSession();
  if (!s) redirect("/sign-in");
  const path = (await headers()).get("x-pathname") ?? "";
  if (!rolesForPath(path).includes(s.role)) {
    await record({ action: "ACCESS", targetType: "page", targetId: path, outcome: "denied" }, s);
    forbidden();
  }
  return s;
}
