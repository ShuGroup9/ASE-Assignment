/**
 * @file tests/component/auth/AuditLogTable.test.tsx
 * @description AuditLogTable; filter form, result summary, UTC times and placeholders, outcomes,
 *              and pagination links that keep the filters.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import AuditLogTable, { type AuditLogRow, type AuditLogTableProps } from "@/components/auth/AuditLogTable";

const ACTIONS = ["SIGN_IN", "SIGN_OUT"] as const;
const NO_FILTERS = { user: "", action: "", from: "", to: "" };

const signIn: AuditLogRow = {
  id: 1,
  occurredAt: "2026-03-05T23:07:00Z",
  user: "Joe",
  role: "student",
  action: "SIGN_IN",
  target: null,
  outcome: "success",
};
const denied: AuditLogRow = {
  id: 2,
  occurredAt: "2026-03-04T09:15:00Z",
  user: null,
  role: null,
  action: "SIGN_IN",
  target: "j.smith@student.example.ac.uk",
  outcome: "denied",
};
const locked: AuditLogRow = { ...denied, id: 3, outcome: "locked", user: "Site Admin", role: "admin" };

function renderTable(props: Partial<AuditLogTableProps> = {}) {
  return render(
    <AuditLogTable
      entries={[signIn, denied, locked]}
      filters={NO_FILTERS}
      actions={ACTIONS}
      page={1}
      pageSize={50}
      total={3}
      {...props}
    />,
  );
}

const bodyRows = () => screen.getAllByRole("row").slice(1);
const pager = () => screen.getByRole("navigation", { name: "Audit log pages" });

describe("<AuditLogTable /> filters", () => {
  it("has a page heading and a GET search form targeting the base path", () => {
    renderTable();

    expect(screen.getByRole("heading", { level: 1, name: "Audit log" })).toBeInTheDocument();
    const search = screen.getByRole("search");
    expect(search).toHaveAttribute("method", "get");
    expect(search).toHaveAttribute("action", "/admin/audit");
    expect(within(search).getByRole("button", { name: "Apply filters" })).toHaveAttribute("type", "submit");
  });

  it("uses a custom base path for the form", () => {
    renderTable({ basePath: "/internal/audit" });

    expect(screen.getByRole("search")).toHaveAttribute("action", "/internal/audit");
  });

  it("pre-fills each filter and names it for the query string", () => {
    renderTable({ filters: { user: "Joe", action: "SIGN_OUT", from: "2026-03-01", to: "2026-03-31" } });

    expect(screen.getByRole("searchbox", { name: "User" })).toHaveValue("Joe");
    expect(screen.getByRole("searchbox", { name: "User" })).toHaveAttribute("name", "user");
    expect(screen.getByRole("combobox", { name: "Action" })).toHaveValue("SIGN_OUT");
    expect(screen.getByRole("combobox", { name: "Action" })).toHaveAttribute("name", "action");
    expect(screen.getByLabelText("From")).toHaveValue("2026-03-01");
    expect(screen.getByLabelText("From")).toHaveAttribute("type", "date");
    expect(screen.getByLabelText("To")).toHaveValue("2026-03-31");
    expect(screen.getByLabelText("To")).toHaveAttribute("name", "to");
  });

  it("offers 'All actions' plus the given actions", () => {
    renderTable();

    const options = within(screen.getByRole("combobox", { name: "Action" })).getAllByRole("option");
    expect(options.map((o) => [o.getAttribute("value"), o.textContent])).toEqual([
      ["", "All actions"],
      ["SIGN_IN", "SIGN_IN"],
      ["SIGN_OUT", "SIGN_OUT"],
    ]);
  });
});

describe("<AuditLogTable /> summary", () => {
  it.each([
    [{ page: 1, pageSize: 50, total: 3 }, "Showing 1-3 of 3 entries, newest first"],
    [{ page: 1, pageSize: 50, total: 120 }, "Showing 1-50 of 120 entries, newest first"],
    [{ page: 2, pageSize: 50, total: 120 }, "Showing 51-100 of 120 entries, newest first"],
    [{ page: 3, pageSize: 50, total: 120 }, "Showing 101-120 of 120 entries, newest first"],
    [{ page: 1, pageSize: 50, total: 0, entries: [] }, "Showing 0 entries"],
  ])("for %o says '%s'", (props, text) => {
    renderTable(props);

    expect(screen.getByText(text)).toHaveAttribute("aria-live", "polite");
  });

  it("describes the table", () => {
    renderTable();

    expect(screen.getByRole("table")).toHaveAccessibleDescription("Showing 1-3 of 3 entries, newest first");
  });
});

describe("<AuditLogTable /> rows", () => {
  it("has the expected column headers", () => {
    renderTable();

    expect(screen.getAllByRole("columnheader").map((h) => h.textContent)).toEqual([
      "Time (UTC)",
      "User",
      "Role",
      "Action",
      "Target",
      "Outcome",
    ]);
  });

  it("shows each entry in the given order", () => {
    renderTable();

    expect(bodyRows()).toHaveLength(3);
    expect(within(bodyRows()[0]!).getAllByRole("cell").map((c) => c.textContent)).toEqual([
      "05/03/2026 23:07",
      "Joe",
      "Student",
      "SIGN_IN",
      "-",
      "Success",
    ]);
  });

  it("shows the time in UTC with a machine-readable datetime", () => {
    renderTable();

    const time = within(bodyRows()[0]!).getByText("05/03/2026 23:07");
    expect(time.tagName).toBe("TIME");
    expect(time).toHaveAttribute("datetime", "2026-03-05T23:07:00Z");
  });

  it("shows '-' for a missing user, role or target", () => {
    renderTable({ entries: [denied] });

    expect(within(bodyRows()[0]!).getAllByRole("cell").map((c) => c.textContent)).toEqual([
      "04/03/2026 09:15",
      "-",
      "-",
      "SIGN_IN",
      "j.smith@student.example.ac.uk",
      "Denied",
    ]);
  });

  it("labels each outcome in words, with a tick only for success", () => {
    renderTable();

    const outcomes = bodyRows().map((row) => within(row).getAllByRole("cell").at(-1)!);
    expect(outcomes.map((c) => c.textContent)).toEqual(["Success", "Denied", "Locked"]);
    expect(outcomes[0]!.querySelector("svg")).toHaveClass("bi-check");
    expect(outcomes[1]!.querySelector("svg")).toHaveClass("bi-x");
    expect(outcomes[2]!.querySelector("svg")).toHaveClass("bi-x");
  });

  it("explains when no entries match", () => {
    renderTable({ entries: [], total: 0 });

    expect(screen.getByRole("cell", { name: "No entries match these filters." })).toHaveAttribute("colspan", "6");
  });
});

describe("<AuditLogTable /> pagination", () => {
  it.each([
    ["no entries", { entries: [], total: 0 }],
    ["one full page", { total: 50 }],
  ])("is hidden with %s", (_, props) => {
    renderTable(props);

    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("shows one link per page and marks the current one", () => {
    renderTable({ page: 2, total: 120 });

    const current = within(pager()).getByRole("link", { name: "2" });
    expect(current).toHaveAttribute("aria-current", "page");
    expect(current.closest("li")).toHaveClass("active");
    expect(within(pager()).getByRole("link", { name: "1" })).not.toHaveAttribute("aria-current");
    expect(within(pager()).getByRole("link", { name: "3" })).toBeInTheDocument();
    expect(within(pager()).queryByRole("link", { name: "4" })).not.toBeInTheDocument();
  });

  it("links page 1 to the bare base path", () => {
    renderTable({ page: 2, total: 120 });

    expect(within(pager()).getByRole("link", { name: "1" })).toHaveAttribute("href", "/admin/audit");
    expect(within(pager()).getByRole("link", { name: "Previous" })).toHaveAttribute("href", "/admin/audit");
    expect(within(pager()).getByRole("link", { name: "Next" })).toHaveAttribute("href", "/admin/audit?page=3");
  });

  it("disables Previous on the first page", () => {
    renderTable({ page: 1, total: 120 });

    expect(within(pager()).queryByRole("link", { name: "Previous" })).not.toBeInTheDocument();
    expect(within(pager()).getByText("Previous").closest("li")).toHaveClass("disabled");
    expect(within(pager()).getByRole("link", { name: "Next" })).toHaveAttribute("href", "/admin/audit?page=2");
  });

  it("disables Next on the last page", () => {
    renderTable({ page: 3, total: 120 });

    expect(within(pager()).queryByRole("link", { name: "Next" })).not.toBeInTheDocument();
    expect(within(pager()).getByText("Next").closest("li")).toHaveClass("disabled");
  });

  it("keeps the active filters in every page link and drops empty ones", () => {
    renderTable({ page: 2, total: 120, filters: { user: "Joe Smith", action: "SIGN_IN", from: "", to: "2026-03-31" } });

    expect(within(pager()).getByRole("link", { name: "3" })).toHaveAttribute(
      "href",
      "/admin/audit?user=Joe+Smith&action=SIGN_IN&to=2026-03-31&page=3",
    );
    expect(within(pager()).getByRole("link", { name: "1" })).toHaveAttribute(
      "href",
      "/admin/audit?user=Joe+Smith&action=SIGN_IN&to=2026-03-31",
    );
  });

  it("uses a custom base path for page links", () => {
    renderTable({ page: 1, total: 120, basePath: "/internal/audit" });

    expect(within(pager()).getByRole("link", { name: "Next" })).toHaveAttribute("href", "/internal/audit?page=2");
  });
});

describe("<AuditLogTable /> page size", () => {
  it("offers 50, 100 and 200 per page and shows the current size", () => {
    renderTable({ pageSize: 100 });

    const select = screen.getByRole("combobox", { name: "Per page" });
    expect(select).toHaveAttribute("name", "pageSize");
    expect(select).toHaveValue("100");
    expect(within(select).getAllByRole("option").map((o) => o.textContent)).toEqual(["50", "100", "200"]);
  });

  it("keeps a non-default page size in page links", () => {
    renderTable({ page: 1, pageSize: 100, total: 250 });

    expect(within(pager()).getByRole("link", { name: "Next" })).toHaveAttribute("href", "/admin/audit?pageSize=100&page=2");
    expect(screen.getByText("Showing 1-100 of 250 entries, newest first")).toBeInTheDocument();
  });
});
