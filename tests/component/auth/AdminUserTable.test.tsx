/**
 * @file tests/component/auth/AdminUserTable.test.tsx
 * @description AdminUserTable; search filters, rows and status text, role change, reset-link and deletion requests
 *              (URL, method, CSRF header), result alerts and focus, per-row pending state, paging.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { useRouter } from "next/navigation";
import AdminUserTable, {
  RESET_LINK_MINUTES,
  type AdminUserRow,
  type AdminUserTableProps,
} from "@/components/auth/AdminUserTable";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

const fetchMock = vi.fn<typeof fetch>();
const refresh = vi.fn();

const LOCKED_UNTIL = "2026-11-29T15:30:00Z";
const joe: AdminUserRow = {
  id: "00000000-0000-4000-8000-000000000001",
  displayName: "Joe Smith",
  email: "j.smith@student.example.ac.uk",
  role: "student",
  status: "active"
};
const john: AdminUserRow = {
  id: "00000000-0000-4000-8000-000000000101",
  displayName: "Dr A John",
  email: "a.john@example.ac.uk",
  role: "supervisor",
  status: "disabled"
};
const admin: AdminUserRow = {
  id: "00000000-0000-4000-8000-000000000201",
  displayName: "Site Admin",
  email: "admin@example.ac.uk",
  role: "admin",
  status: "locked",
  lockedUntil: LOCKED_UNTIL,
};

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

function renderTable(props: Partial<AdminUserTableProps> = {}) {
  return render(<AdminUserTable users={[joe, john, admin]} filters={{ q: "", role: "" }} {...props} />);
}

const rowFor = (name: string) => screen.getByRole("cell", { name }).closest("tr")!;
const roleSelect = (name: string) => screen.getByRole("combobox", { name: `Role for ${name}` });
const actionName = (action: string, joiner: string, name: string) => new RegExp(`^${action}\\s*${joiner} ${name}$`);
const saveButton = (name: string) => screen.getByRole("button", { name: actionName("Save role", "for", name) });
const resetButton = (name: string) => screen.getByRole("button", { name: actionName("Send reset link", "to", name) });
const deleteButton = (name: string) => screen.getByRole("button", { name: new RegExp(`^Delete user\\s*${name}$`) });
const cancelDeletionButton = (name: string) =>
  screen.getByRole("button", { name: actionName("Cancel deletion", "of", name) });
const click = (el: HTMLElement) => act(async () => fireEvent.click(el));

function deferred() {
  let resolve!: (r: Response) => void;
  const promise = new Promise<Response>((r) => (resolve = r));
  return { promise, resolve };
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.mocked(useRouter).mockReturnValue({ refresh } as unknown as ReturnType<typeof useRouter>);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("<AdminUserTable /> filters", () => {
  it("has a page heading and a GET search form", () => {
    const { container } = renderTable();

    expect(screen.getByRole("heading", { level: 1, name: "Users" })).toBeInTheDocument();
    const search = screen.getByRole("search");
    expect(search).toBe(container.querySelector("form"));
    expect(search).toHaveAttribute("method", "get");
    expect(within(search).getByRole("button", { name: "Search" })).toHaveAttribute("type", "submit");
  });

  it("pre-fills the filters from the URL", () => {
    renderTable({ filters: { q: "joe", role: "supervisor" } });

    expect(screen.getByRole("searchbox", { name: "Search by name or email" })).toHaveValue("joe");
    expect(screen.getByRole("combobox", { name: "Role" })).toHaveValue("supervisor");
  });

  it("offers every role plus 'All roles' in the filter", () => {
    renderTable();

    const filter = screen.getByRole("combobox", { name: "Role" });
    expect(filter).toHaveValue("");
    expect(within(filter).getAllByRole("option").map((o) => [o.getAttribute("value"), o.textContent])).toEqual([
      ["", "All roles"],
      ["student", "Student"],
      ["supervisor", "Supervisor"],
      ["admin", "Admin"],
    ]);
  });

  it("names the filter fields for the query string", () => {
    renderTable();

    expect(screen.getByRole("searchbox", { name: "Search by name or email" })).toHaveAttribute("name", "q");
    expect(screen.getByRole("combobox", { name: "Role" })).toHaveAttribute("name", "role");
  });
});

describe("<AdminUserTable /> rows", () => {
  it("has the expected column headers", () => {
    renderTable();

    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Name",
      "Email",
      "Role",
      "Status",
      "Actions",
    ]);
  });

  it("shows one row per user with name, email and current role", () => {
    renderTable();

    expect(screen.getAllByRole("row")).toHaveLength(4);
    expect(within(rowFor("Joe Smith")).getByRole("cell", { name: "j.smith@student.example.ac.uk" })).toBeInTheDocument();
    expect(roleSelect("Joe Smith")).toHaveValue("student");
    expect(roleSelect("Dr A John")).toHaveValue("supervisor");
    expect(roleSelect("Site Admin")).toHaveValue("admin");
  });

  it("describes each status, including when a lock ends", () => {
    renderTable({ users: [joe, john, admin, { ...admin, id: "00000000-0000-4000-8000-000000000202", displayName: "No Time", lockedUntil: null }] });

    const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(LOCKED_UNTIL));
    expect(rowFor("Joe Smith")).toHaveTextContent("Active");
    expect(rowFor("Dr A John")).toHaveTextContent("Disabled");
    expect(rowFor("Site Admin")).toHaveTextContent(`Locked until ${time}`);
    expect(within(rowFor("No Time")).getByRole("cell", { name: "Locked" })).toBeInTheDocument();
  });

  it("explains when no users match", () => {
    renderTable({ users: [] });

    expect(screen.getByRole("cell", { name: "No users match these filters." })).toHaveAttribute("colspan", "5");
  });

  it("gives every action button a name that includes the user", () => {
    renderTable();

    expect(saveButton("Joe Smith")).toBeEnabled();
    expect(resetButton("Joe Smith")).toBeEnabled();
    expect(saveButton("Joe Smith")).toHaveAttribute("type", "button");
  });
});

describe("<AdminUserTable /> changing a role", () => {
  it("PATCHes the chosen role with the CSRF token", async () => {
    fetchMock.mockResolvedValueOnce(json(200, {}));
    renderTable({ csrfToken: "tok-123" });

    fireEvent.change(roleSelect("Joe Smith"), { target: { value: "admin" } });
    await click(saveButton("Joe Smith"));

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(`/api/admin/users/${joe.id}/role`, {
      method: "PATCH",
      body: JSON.stringify({ role: "admin" }),
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "x-csrf-token": "tok-123" },
    });
  });

  it("omits the CSRF header when there is no token", async () => {
    fetchMock.mockResolvedValueOnce(json(200, {}));
    renderTable();

    await click(saveButton("Joe Smith"));

    expect(fetchMock.mock.calls[0]?.[1]?.headers).toEqual({ "Content-Type": "application/json" });
  });

  it("sends the current role when it was not changed", async () => {
    fetchMock.mockResolvedValueOnce(json(200, {}));
    renderTable();

    await click(saveButton("Dr A John"));

    expect(fetchMock.mock.calls[0]?.[1]?.body).toBe(JSON.stringify({ role: "supervisor" }));
  });

  it("encodes the user id in the URL", async () => {
    fetchMock.mockResolvedValueOnce(json(200, {}));
    renderTable({ users: [{ ...john, id: "u/2" }] });

    await click(saveButton("Dr A John"));

    expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/admin/users/u%2F2/role");
  });

  it("keeps role choices per row", async () => {
    fetchMock.mockResolvedValue(json(200, {}));
    renderTable();

    fireEvent.change(roleSelect("Joe Smith"), { target: { value: "supervisor" } });
    fireEvent.change(roleSelect("Site Admin"), { target: { value: "student" } });

    expect(roleSelect("Joe Smith")).toHaveValue("supervisor");
    expect(roleSelect("Dr A John")).toHaveValue("supervisor");
    expect(roleSelect("Site Admin")).toHaveValue("student");
  });

  it("confirms success, focuses the message and refreshes the page data", async () => {
    fetchMock.mockResolvedValueOnce(json(200, {}));
    renderTable();

    fireEvent.change(roleSelect("Joe Smith"), { target: { value: "supervisor" } });
    await click(saveButton("Joe Smith"));

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Joe Smith is now Supervisor.");
    expect(status).toHaveFocus();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("shows the server's message when the change is refused", async () => {
    fetchMock.mockResolvedValueOnce(json(403, { message: "You cannot remove the last admin." }));
    renderTable();

    await click(saveButton("Site Admin"));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Could not change the role for Site Admin.");
    expect(alert).toHaveTextContent("You cannot remove the last admin.");
    expect(alert).toHaveFocus();
    expect(refresh).not.toHaveBeenCalled();
  });

  it.each([
    ["a refusal without a message", json(500)],
    ["a non-JSON error body", new Response("<html>", { status: 502 })],
    ["a network failure", new TypeError("Failed to fetch")],
  ])("falls back to 'Try again' on %s", async (_, response) => {
    if (response instanceof Error) fetchMock.mockRejectedValueOnce(response);
    else fetchMock.mockResolvedValueOnce(response);
    renderTable();

    await click(saveButton("Joe Smith"));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Could not change the role for Joe Smith.");
    expect(alert).toHaveTextContent("Try again in a moment.");
    expect(saveButton("Joe Smith")).toBeEnabled();
  });
});

describe("<AdminUserTable /> sending a reset link", () => {
  it("POSTs to the reset-link endpoint with the CSRF token", async () => {
    fetchMock.mockResolvedValueOnce(json(202, {}));
    renderTable({ csrfToken: "tok-123" });

    await click(resetButton("Dr A John"));

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(`/api/admin/users/${john.id}/reset-link`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "x-csrf-token": "tok-123" },
    });
  });

  it("confirms who it went to and how long it lasts, without refreshing", async () => {
    fetchMock.mockResolvedValueOnce(json(202, {}));
    renderTable();

    await click(resetButton("Joe Smith"));

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Reset link sent to j.smith@student.example.ac.uk.");
    expect(status).toHaveTextContent(`expires in ${RESET_LINK_MINUTES} minutes`);
    expect(status).toHaveTextContent("You will not see the new password.");
    expect(status).toHaveFocus();
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows the server's message on failure", async () => {
    fetchMock.mockResolvedValueOnce(json(409, { message: "This account is disabled." }));
    renderTable();

    await click(resetButton("Dr A John"));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Could not send a reset link to a.john@example.ac.uk.");
    expect(alert).toHaveTextContent("This account is disabled.");
  });

  it("shows a generic error on a network failure", async () => {
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    renderTable();

    await click(resetButton("Joe Smith"));

    expect(screen.getByRole("alert")).toHaveTextContent("Could not send a reset link to j.smith@student.example.ac.uk.");
    expect(screen.getByRole("alert")).toHaveTextContent("Try again in a moment.");
  });
});

describe("<AdminUserTable /> pending state", () => {
  it("disables only the busy row and labels the busy action", async () => {
    const save = deferred();
    fetchMock.mockReturnValueOnce(save.promise);
    renderTable();

    fireEvent.click(saveButton("Joe Smith"));

    expect(screen.getByRole("button", { name: actionName("Saving\\.\\.\\.", "for", "Joe Smith") })).toBeDisabled();
    expect(resetButton("Joe Smith")).toBeDisabled();
    expect(roleSelect("Joe Smith")).toBeDisabled();
    expect(saveButton("Dr A John")).toBeEnabled();
    expect(roleSelect("Dr A John")).toBeEnabled();

    await act(async () => save.resolve(json(200, {})));
    expect(saveButton("Joe Smith")).toBeEnabled();
    expect(roleSelect("Joe Smith")).toBeEnabled();
  });

  it("labels a pending reset link as sending", async () => {
    const reset = deferred();
    fetchMock.mockReturnValueOnce(reset.promise);
    renderTable();

    fireEvent.click(resetButton("Site Admin"));

    expect(screen.getByRole("button", { name: actionName("Sending\\.\\.\\.", "to", "Site Admin") })).toBeDisabled();
    expect(saveButton("Site Admin")).toBeDisabled();

    await act(async () => reset.resolve(json(202, {})));
  });

  it("clears the previous result when a new action starts", async () => {
    fetchMock.mockResolvedValueOnce(json(500));
    renderTable();
    await click(saveButton("Joe Smith"));
    expect(screen.getByRole("alert")).toBeInTheDocument();

    const next = deferred();
    fetchMock.mockReturnValueOnce(next.promise);
    fireEvent.click(resetButton("Dr A John"));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await act(async () => next.resolve(json(202, {})));
  });
});

describe("<AdminUserTable /> deleting a user", () => {
  const DUE = "2026-12-26T12:00:00Z";
  const leaving: AdminUserRow = { ...joe, deletionDueAt: DUE };

  it("asks first, then POSTs to the deletion endpoint with the CSRF token", async () => {
    const confirm = vi.fn(() => true);
    vi.stubGlobal("confirm", confirm);
    fetchMock.mockResolvedValueOnce(json(202, { deletionDueAt: DUE }));
    renderTable({ csrfToken: "tok-123" });

    await click(deleteButton("Joe Smith"));

    expect(confirm).toHaveBeenCalledExactlyOnceWith(expect.stringContaining("erased after 21 days"));
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(`/api/admin/users/${joe.id}/deletion`, {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "x-csrf-token": "tok-123" },
    });
    expect(screen.getByRole("status")).toHaveTextContent("Joe Smith will be deleted on 26 Dec 2026.");
    expect(refresh).toHaveBeenCalled();
  });

  it("does nothing when the admin does not confirm", async () => {
    vi.stubGlobal("confirm", vi.fn(() => false));
    renderTable();

    await click(deleteButton("Joe Smith"));

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows the server's reason when deletion is refused", async () => {
    vi.stubGlobal("confirm", vi.fn(() => true));
    fetchMock.mockResolvedValueOnce(json(409, { error: "last_admin", message: "There must always be at least one active admin." }));
    renderTable();

    await click(deleteButton("Site Admin"));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Could not delete Site Admin.");
    expect(alert).toHaveTextContent("There must always be at least one active admin.");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows when a pending account will be deleted and allows only cancelling", () => {
    renderTable({ users: [leaving] });

    expect(within(rowFor("Joe Smith")).getByText("Deleting on 26 Dec 2026")).toBeInTheDocument();
    expect(saveButton("Joe Smith")).toBeDisabled();
    expect(resetButton("Joe Smith")).toBeDisabled();
    expect(roleSelect("Joe Smith")).toBeDisabled();
    expect(cancelDeletionButton("Joe Smith")).toBeEnabled();
  });

  it("cancels without asking, using DELETE", async () => {
    const confirm = vi.fn();
    vi.stubGlobal("confirm", confirm);
    fetchMock.mockResolvedValueOnce(json(200, { ok: true }));
    renderTable({ users: [leaving] });

    await click(cancelDeletionButton("Joe Smith"));

    expect(confirm).not.toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledExactlyOnceWith(
      `/api/admin/users/${joe.id}/deletion`,
      expect.objectContaining({ method: "DELETE" }),
    );
    expect(screen.getByRole("status")).toHaveTextContent("Deletion of Joe Smith cancelled.");
    expect(refresh).toHaveBeenCalled();
  });
});

describe("<AdminUserTable /> paging", () => {
  const pager = () => screen.getByRole("navigation", { name: "User pages" });

  it("is hidden when everything fits on one page", () => {
    renderTable({ page: 1, pageSize: 50, total: 3 });
    expect(screen.queryByRole("navigation", { name: "User pages" })).not.toBeInTheDocument();
  });

  it("shows the current page and links that keep the filters", () => {
    renderTable({ page: 2, pageSize: 50, total: 160, filters: { q: "smith", role: "student" } });

    expect(within(pager()).getByText("Page 2 of 4")).toHaveAttribute("aria-current", "page");
    expect(within(pager()).getByRole("link", { name: "Previous" })).toHaveAttribute("href", "/admin/users?q=smith&role=student");
    expect(within(pager()).getByRole("link", { name: "Next" })).toHaveAttribute(
      "href",
      "/admin/users?q=smith&role=student&page=3",
    );
  });

  it("disables Next on the last page", () => {
    renderTable({ page: 4, pageSize: 50, total: 160 });
    expect(within(pager()).queryByRole("link", { name: "Next" })).not.toBeInTheDocument();
    expect(within(pager()).getByText("Next").closest("li")).toHaveClass("disabled");
  });
});
