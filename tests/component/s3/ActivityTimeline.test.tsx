/**
 * @file tests/component/s3/ActivityTimeline.test.tsx
 * @description Filterable timeline (FR-08); source labels, grouping by day, filters kept in the form, paging links.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */
import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import ActivityTimeline, { type ActivityItemView } from "@/components/s3/ActivityTimeline";
import { EMPTY_FILTER } from "@/lib/s3/activity-filter";

const items: ActivityItemView[] = [
  { id: "1", source: "github", type: "commit", title: "feat: login", url: "https://github.com/o/r/commit/1", occurredAt: "2026-12-07T10:00:00Z", metadata: { sha: "abc123" } },
  { id: "2", source: "trello", type: "card_moved", title: "Login page", url: null, occurredAt: "2026-12-07T09:00:00Z", metadata: { from: "To do", to: "Done" } },
  { id: "3", source: "github", type: "pull_request", title: "#4 Login", url: null, occurredAt: "2026-12-05T09:00:00Z", metadata: { state: "merged" } },
];

describe("<ActivityTimeline />", () => {
  it("groups items by day and labels each with its source and type", () => {
    render(<ActivityTimeline items={items} total={3} page={1} pageSize={50} filter={EMPTY_FILTER} basePath="/activity" />);
    const today = screen.getByRole("region", { name: "Monday, 7 December 2026" });
    const rows = within(today).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getByText("GitHub")).toBeInTheDocument();
    expect(within(rows[0]).getByText("Commit")).toBeInTheDocument();
    expect(within(rows[0]).getByRole("link", { name: /feat: login/ })).toHaveAttribute("href", "https://github.com/o/r/commit/1");
    expect(within(rows[1]).getByText("Trello")).toBeInTheDocument();
    expect(within(rows[1]).getByText("To do → Done")).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Saturday, 5 December 2026" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("3 items.");
  });

  it("keeps the current filters in a GET form and offers to clear them", () => {
    const filter = { ...EMPTY_FILTER, sources: ["trello" as const], types: ["card_moved" as const], from: "2026-12-01", q: "login" };
    render(<ActivityTimeline items={[items[1]]} total={1} page={1} pageSize={50} filter={filter} basePath="/activity" />);
    const form = screen.getByRole("search", { name: "Filter activity" });
    expect(form).toHaveAttribute("method", "get");
    expect(within(form).getByRole("checkbox", { name: "Trello" })).toBeChecked();
    expect(within(form).getByRole("checkbox", { name: "GitHub" })).not.toBeChecked();
    expect(within(form).getByRole("checkbox", { name: "Card moved" })).toBeChecked();
    expect(within(form).getByLabelText("From")).toHaveValue("2026-12-01");
    expect(within(form).getByRole("searchbox", { name: "Search titles" })).toHaveValue("login");
    expect(screen.getByRole("link", { name: "Clear filters" })).toHaveAttribute("href", "/activity");
    expect(screen.getByRole("status")).toHaveTextContent("1 item match these filters.");
  });

  it("links to older and newer pages, keeping the filters", () => {
    const filter = { ...EMPTY_FILTER, sources: ["github" as const], page: 2 };
    render(<ActivityTimeline items={items} total={120} page={2} pageSize={50} filter={filter} basePath="/activity" />);
    const nav = screen.getByRole("navigation", { name: "Activity pages" });
    expect(within(nav).getByRole("link", { name: "Newer" })).toHaveAttribute("href", "/activity?source=github");
    expect(within(nav).getByRole("link", { name: "Older" })).toHaveAttribute("href", "/activity?source=github&page=3");
  });

  it("shows the empty message only when nothing is filtered", () => {
    const { rerender } = render(
      <ActivityTimeline items={[]} total={0} page={1} pageSize={50} filter={EMPTY_FILTER} basePath="/activity" emptyMessage={<p>Connect a tool</p>} />,
    );
    expect(screen.getByText("Connect a tool")).toBeInTheDocument();
    rerender(
      <ActivityTimeline items={[]} total={0} page={1} pageSize={50} filter={{ ...EMPTY_FILTER, q: "x" }} basePath="/activity" emptyMessage={<p>Connect a tool</p>} />,
    );
    expect(screen.queryByText("Connect a tool")).not.toBeInTheDocument();
  });
});
