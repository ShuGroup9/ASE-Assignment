/**
 * @file tests/component/app/auth-pages.test.tsx
 * @description Auth route pages; how /sign-in, /reset-password/[token], /admin/users and /admin/audit
 *              turn URL params into component props (allow-listing, trimming, length limits).
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useRouter } from "next/navigation";
import SignInPage, { metadata as signInMetadata } from "@/app/(public)/sign-in/page";
import ResetPasswordPage, { metadata as resetMetadata } from "@/app/(public)/reset-password/[token]/page";
import AdminUsersPage from "@/app/(internal)/admin/users/page";
import AdminAuditPage from "@/app/(internal)/admin/audit/page";
import { AUDIT_ACTIONS } from "@/lib/auth/config";
import { peekSession, requirePageSession, type SessionInfo } from "@/lib/auth/session";
import { listUsers } from "@/lib/auth/admin";
import { auditActions, queryAudit } from "@/lib/auth/audit";

vi.mock("next/navigation", () => ({ useRouter: vi.fn(), redirect: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ peekSession: vi.fn(), requirePageSession: vi.fn() }));
vi.mock("@/lib/auth/admin", () => ({ listUsers: vi.fn(), USERS_PAGE_SIZE: 50 }));
vi.mock("@/lib/auth/audit", () => ({ queryAudit: vi.fn(), record: vi.fn(), auditActions: vi.fn() }));

// Another feature's action, as if read from the database.
const LOGGED_ACTIONS = [...AUDIT_ACTIONS, "EXPORT_CSV"].sort();

const admin: SessionInfo = {
  userId: "00000000-0000-4000-8000-000000000201",
  role: "admin",
  displayName: "Site Admin",
  idleExpiresAt: new Date(),
  csrfToken: "csrf",
};

type SearchParams = Record<string, string | string[] | undefined>;
const withSearch = (searchParams: SearchParams) => ({
  params: Promise.resolve({}),
  searchParams: Promise.resolve(searchParams),
});

beforeEach(() => {
  vi.mocked(useRouter).mockReturnValue({ push: vi.fn(), refresh: vi.fn() } as unknown as ReturnType<typeof useRouter>);
  vi.mocked(peekSession).mockResolvedValue(null);
  vi.mocked(requirePageSession).mockResolvedValue(admin);
  vi.mocked(listUsers).mockResolvedValue({ rows: [], total: 0 });
  vi.mocked(queryAudit).mockResolvedValue({ rows: [], total: 0 });
  vi.mocked(auditActions).mockResolvedValue(LOGGED_ACTIONS);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("/sign-in page", () => {
  it("is titled 'Sign in'", () => {
    expect(signInMetadata.title).toBe("Sign in");
  });

  it.each([
    ["signed-out", "You have signed out."],
    ["timed-out", "You were signed out because you were inactive."],
    ["password-reset", "Your password has been changed."],
  ])("passes the known notice %s to the form", async (notice, title) => {
    render(await SignInPage(withSearch({ notice })));
    expect(screen.getByRole("status")).toHaveTextContent(title);
  });

  it.each([
    ["no notice", {}],
    ["an unknown notice", { notice: "<script>alert(1)</script>" }],
    ["a repeated notice", { notice: ["signed-out", "timed-out"] }],
  ])("shows no notice for %s", async (_, params) => {
    render(await SignInPage(withSearch(params)));
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});

describe("/reset-password/[token] page", () => {
  it("is titled and sends no referrer (the token is in the URL)", () => {
    expect(resetMetadata.title).toBe("Reset password");
    expect(resetMetadata.referrer).toBe("no-referrer");
  });

  it("passes the token from the URL to the form", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetchMock);
    render(await ResetPasswordPage({ params: Promise.resolve({ token: "abc123" }), searchParams: Promise.resolve({}) }));

    fireEvent.change(screen.getByLabelText("New password"), { target: { value: "purple elephant tuesday" } });
    fireEvent.change(screen.getByLabelText("Confirm new password"), { target: { value: "purple elephant tuesday" } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Set new password" })));
    expect(JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body))).toMatchObject({ token: "abc123" });
  });
});

describe("/admin/users page", () => {
  const search = () => screen.getByRole("searchbox", { name: "Search by name or email" });
  const role = () => screen.getByRole("combobox", { name: "Role" });

  it("starts with empty filters", async () => {
    render(await AdminUsersPage(withSearch({})));
    expect(search()).toHaveValue("");
    expect(role()).toHaveValue("");
  });

  it("trims the search text and keeps a valid role", async () => {
    render(await AdminUsersPage(withSearch({ q: "  ada  ", role: "supervisor" })));
    expect(search()).toHaveValue("ada");
    expect(role()).toHaveValue("supervisor");
  });

  it("limits the search text to 200 characters", async () => {
    render(await AdminUsersPage(withSearch({ q: "x".repeat(500) })));
    expect(search()).toHaveValue("x".repeat(200));
  });

  it.each([
    ["an unknown role", { role: "root" }],
    ["a role label instead of its value", { role: "Admin" }],
    ["a repeated role", { role: ["admin", "student"] }],
  ])("drops %s", async (_, params) => {
    render(await AdminUsersPage(withSearch(params)));
    expect(role()).toHaveValue("");
  });

  it.each([
    ["3", 3],
    ["0", 1],
    ["abc", 1],
  ])("asks for page %s as page %i", async (page, expected) => {
    render(await AdminUsersPage(withSearch({ page })));
    expect(listUsers).toHaveBeenCalledWith(expect.objectContaining({ page: expected }));
  });

  it("ignores a repeated search parameter", async () => {
    render(await AdminUsersPage(withSearch({ q: ["a", "b"] })));
    expect(search()).toHaveValue("");
  });
});

describe("/admin/audit page", () => {
  const user = () => screen.getByRole("searchbox", { name: "User" });
  const action = () => screen.getByRole("combobox", { name: "Action" });

  it("offers the known audit actions", async () => {
    render(await AdminAuditPage(withSearch({})));
    expect(within(action()).getAllByRole("option").map((o) => o.getAttribute("value"))).toEqual(["", ...LOGGED_ACTIONS]);
  });

  it("keeps valid filters, trimming the user", async () => {
    render(
      await AdminAuditPage(withSearch({ user: "  ada ", action: "SIGN_OUT", from: "2026-03-01", to: "2026-03-31" })),
    );
    expect(user()).toHaveValue("ada");
    expect(action()).toHaveValue("SIGN_OUT");
    expect(screen.getByLabelText("From")).toHaveValue("2026-03-01");
    expect(screen.getByLabelText("To")).toHaveValue("2026-03-31");
  });

  it("limits the user filter to 200 characters", async () => {
    render(await AdminAuditPage(withSearch({ user: "y".repeat(300) })));
    expect(user()).toHaveValue("y".repeat(200));
  });

  it("accepts an action another feature has logged", async () => {
    render(await AdminAuditPage(withSearch({ action: "EXPORT_CSV" })));
    expect(action()).toHaveValue("EXPORT_CSV");
  });

  it.each([
    ["100", 100],
    ["200", 200],
    ["75", 50],
    ["", 50],
  ])("uses page size %s as %i", async (pageSize, expected) => {
    render(await AdminAuditPage(withSearch({ pageSize })));
    expect(queryAudit).toHaveBeenCalledWith(expect.objectContaining({ pageSize: expected }));
    expect(screen.getByLabelText("Per page")).toHaveValue(String(expected));
  });

  it("drops an action that is not on the list", async () => {
    render(await AdminAuditPage(withSearch({ action: "DROP_TABLE" })));
    expect(action()).toHaveValue("");
  });

  it.each([
    ["not a date", "yesterday"],
    ["the wrong format", "01/03/2026"],
    ["an impossible month", "2026-13-01"],
    ["extra text", "2026-03-01T00:00"],
  ])("drops a date that is %s", async (_, value) => {
    render(await AdminAuditPage(withSearch({ from: value, to: value })));
    expect(screen.getByLabelText("From")).toHaveValue("");
    expect(screen.getByLabelText("To")).toHaveValue("");
  });

  it("shows the empty state when there are no audit entries", async () => {
    render(await AdminAuditPage(withSearch({ page: "3" })));
    expect(screen.getByText("Showing 0 entries")).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });
});
