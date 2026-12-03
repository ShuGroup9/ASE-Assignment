/**
 * @file tests/unit/proxy.test.ts
 * @description Proxy; CSP on every response; page requests need a valid session and the right role for the path.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { UserRole } from "@/db/auth/schema";
import { proxy } from "@/proxy";
import { SESSION_COOKIE } from "@/lib/auth/config";
import { record } from "@/lib/auth/audit";
import { validateSessionToken, type SessionInfo } from "@/lib/auth/session";

vi.mock("@/lib/auth/session", () => ({ validateSessionToken: vi.fn() }));
vi.mock("@/lib/auth/audit", () => ({ record: vi.fn() }));

const request = (path: string, cookie?: string) =>
  new NextRequest(`https://localhost:8443${path}`, cookie ? { headers: { cookie: `${SESSION_COOKIE}=${cookie}` } } : undefined);

const signedInAs = (role: UserRole) =>
  vi.mocked(validateSessionToken).mockResolvedValue({ userId: "u1", role, displayName: "X", idleExpiresAt: new Date(), csrfToken: "c" } satisfies SessionInfo);

const location = (r: Response) => {
  const value = r.headers.get("location");
  return value === null ? null : new URL(value).pathname;
};

afterEach(() => {
  vi.resetAllMocks();
});

describe("proxy", () => {
  it.each(["/", "/sign-in", "/reset-password/some-token", "/robots.txt", "/sitemap.xml"])("lets anyone open %s without a lookup", async (path) => {
    const response = await proxy(request(path));
    expect(location(response)).toBeNull();
    expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(response.headers.get("content-security-policy")).toContain("worker-src 'none'");
    expect(validateSessionToken).not.toHaveBeenCalled();
  });

  it.each(["/dashboard", "/admin/users", "/reset-passwordx"])("redirects %s to /sign-in without a cookie", async (path) => {
    const response = await proxy(request(path));
    expect(response.status).toBe(307);
    expect(location(response)).toBe("/sign-in");
    expect(response.headers.get("content-security-policy")).toContain("default-src 'self'");
  });

  it("redirects and clears the cookie when the session is expired or revoked", async () => {
    vi.mocked(validateSessionToken).mockResolvedValue(null);
    const response = await proxy(request("/dashboard", "stale"));
    expect(validateSessionToken).toHaveBeenCalledWith("stale", true);
    expect(location(response)).toBe("/sign-in");
    expect(response.headers.get("set-cookie")).toMatch(new RegExp(`^${SESSION_COOKIE}=;`));
  });

  it.each<[UserRole, string]>([
    ["student", "/dashboard"],
    ["supervisor", "/dashboard"],
    ["supervisor", "/supervisor/activity"],
    ["admin", "/admin/users"],
  ])("lets a %s open %s", async (role, path) => {
    signedInAs(role);
    expect(location(await proxy(request(path, "t")))).toBeNull();
    expect(record).not.toHaveBeenCalled();
  });

  it.each<[UserRole, string, string]>([
    ["student", "/admin/users", "/dashboard"],
    ["student", "/supervisor/activity", "/dashboard"],
    ["supervisor", "/admin/audit", "/dashboard"],
    ["admin", "/dashboard", "/admin"],
  ])("sends a %s away from %s to %s and audits it", async (role, path, home) => {
    signedInAs(role);
    expect(location(await proxy(request(path, "t")))).toBe(home);
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ action: "ACCESS", targetId: path, outcome: "denied" }), expect.anything());
  });
});
