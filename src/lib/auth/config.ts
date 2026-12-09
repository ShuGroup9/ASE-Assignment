/**
 * @file src/lib/auth/config.ts
 * @description Auth constants and configuration; used by the proxy, the sign-in page, and the session code.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import type { UserRole } from "@/db/auth/schema";

/** `__Host-` makes the browser insist on Secure, Path=/ and no Domain. */
export const SESSION_COOKIE = "__Host-et_session";
export const CSRF_HEADER = "x-csrf-token";

const MINUTE = 60000;

/** Idle timeout per role; matches the SessionTimeoutDialog props in the (app) and admin layouts. */
export const IDLE_TIMEOUT_MS: Record<UserRole, number> = {
  student: 30 * MINUTE,
  supervisor: 20 * MINUTE,
  admin: 10 * MINUTE,
};
export const ABSOLUTE_TIMEOUT_MS = 24 * 60 * MINUTE;
/** Don't write last_seen_at more often than this. */
export const TOUCH_THROTTLE_MS = MINUTE;

export const LOCKOUT_MAX_FAILURES = 5;
export const LOCKOUT_WINDOW_MS = 15 * MINUTE;

export const RESET_TOKEN_TTL_MS = 30 * MINUTE;
/** An invite link (new account: set your first password) stays valid longer than a reset link. */
export const INVITE_TOKEN_TTL_MS = 72 * 60 * MINUTE;
export const RESET_LINKS_PER_HOUR = 3;
export const DELETION_GRACE_DAYS = 21;

export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 256;

export const AUDIT_ACTIONS = [
  "SIGN_IN",
  "SIGN_OUT",
  "SESSION_EXPIRED",
  "ACCOUNT_LOCKED",
  "ACCESS",
  "CSRF_REJECTED",
  "ROLE_CHANGE",
  "RESET_LINK_SENT",
  "PASSWORD_RESET",
  "AUDIT_VIEW",
  "USER_DELETION_SCHEDULED",
  "USER_DELETION_CANCELLED",
  "USER_ERASED",
  "USER_INVITED",
  "PROJECT_CREATED",
  "TEAM_CREATED",
  "TEAM_DELETED",
  "TEAM_MEMBER_ADDED",
  "TEAM_MEMBER_REMOVED",
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/* Page access, enforced by src/proxy.ts on every page request. API routes check for themselves. */

const matches = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** Pages anyone can open. */
const PUBLIC_PATHS = ["/", "/sign-in", "/reset-password", "/privacy", "/terms", "/robots.txt", "/sitemap.xml"];

/** Who may open other pages, by path prefix; first match wins, anything unlisted is DEFAULT_PAGE_ROLES. */
const PAGE_ROLES: [prefix: string, roles: readonly UserRole[]][] = [
  ["/admin", ["admin"]],
  ["/supervisor", ["supervisor"]],
  // S3: a student's own tool connections and activity timeline.
  ["/connections", ["student"]],
  ["/activity", ["student"]],
];
const DEFAULT_PAGE_ROLES: readonly UserRole[] = ["student", "supervisor"];

export const isPublicPath = (path: string) =>
  PUBLIC_PATHS.some((p) => (p === "/" ? path === "/" : matches(path, p)));

export const rolesForPath = (path: string): readonly UserRole[] =>
  PAGE_ROLES.find(([prefix]) => matches(path, prefix))?.[1] ?? DEFAULT_PAGE_ROLES;

export function homeFor(role: UserRole): string {
  return role === "admin" ? "/admin" : "/dashboard";
}
