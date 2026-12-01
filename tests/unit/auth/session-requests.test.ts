/**
 * @file tests/unit/auth/session-requests.test.ts
 * @description signOut / keepAlive; request shape (method, credentials, CSRF header), result mapping and navigation.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CSRF_HEADER, keepAlive, signOut } from "@/components/auth/session-requests";

const fetchMock = vi.fn<typeof fetch>();
const replace = vi.fn();

const respond = (status: number) => fetchMock.mockResolvedValueOnce(new Response(null, { status }));

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("window", { location: { replace } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("CSRF_HEADER", () => {
  it("is x-csrf-token", () => {
    expect(CSRF_HEADER).toBe("x-csrf-token");
  });
});

describe("signOut", () => {
  it("POSTs same-origin to the sign-out endpoint with the CSRF token", async () => {
    respond(204);
    await signOut("signed-out", "tok-123");
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/auth/sign-out", {
      method: "POST",
      credentials: "same-origin",
      headers: { "x-csrf-token": "tok-123" },
    });
  });

  it("sends no headers when there is no CSRF token", async () => {
    respond(204);
    await signOut("signed-out");
    expect(fetchMock.mock.calls[0]?.[1]?.headers).toBeUndefined();
  });

  it.each(["signed-out", "timed-out"] as const)("on success, replaces the page with sign-in (notice=%s)", async (notice) => {
    respond(200);
    await expect(signOut(notice)).resolves.toBe(true);
    expect(replace).toHaveBeenCalledExactlyOnceWith(`/sign-in?notice=${notice}`);
  });

  it("treats 401 (session already gone) as signed out", async () => {
    respond(401);
    await expect(signOut("signed-out")).resolves.toBe(true);
    expect(replace).toHaveBeenCalledWith("/sign-in?notice=signed-out");
  });

  it.each([403, 500, 503])("returns false and stays on the page when the server answers %i", async (status) => {
    respond(status);
    await expect(signOut("signed-out")).resolves.toBe(false);
    expect(replace).not.toHaveBeenCalled();
  });

  it("returns false and stays on the page when the network fails", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(signOut("signed-out")).resolves.toBe(false);
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("keepAlive", () => {
  it("POSTs same-origin to the keep-alive endpoint with the CSRF token", async () => {
    respond(204);
    await keepAlive("tok-123");

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/auth/keep-alive", {
      method: "POST",
      credentials: "same-origin",
      headers: { "x-csrf-token": "tok-123" },
    });
  });

  it.each([
    [200, "ok"],
    [204, "ok"],
    [401, "expired"],
    [403, "failed"],
    [500, "failed"],
  ] as const)("maps HTTP %i to %s", async (status, expected) => {
    respond(status);

    await expect(keepAlive()).resolves.toBe(expected);
  });

  it("returns failed when the network fails", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(keepAlive()).resolves.toBe("failed");
  });

  it("never navigates", async () => {
    respond(401);
    await keepAlive();
    expect(replace).not.toHaveBeenCalled();
  });
});
