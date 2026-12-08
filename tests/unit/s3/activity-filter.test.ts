/**
 * @file tests/unit/s3/activity-filter.test.ts
 * @description Timeline filters (FR-08) from and to the URL.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */
import { describe, expect, it } from "vitest";
import { EMPTY_FILTER, filterRange, filterToSearchParams, isFiltered, parseActivityFilter } from "@/lib/s3/activity-filter";

describe("parseActivityFilter", () => {
  it("defaults to no filters, page 1", () => {
    expect(parseActivityFilter({})).toEqual(EMPTY_FILTER);
    expect(isFiltered(parseActivityFilter({}))).toBe(false);
  });

  it("reads repeated and comma-separated sources and types, dropping unknown values and duplicates", () => {
    const f = parseActivityFilter({ source: ["github", "gitlab", "github"], type: "commit,card_moved,bogus" });
    expect(f.sources).toEqual(["github"]);
    expect(f.types).toEqual(["commit", "card_moved"]);
  });

  it("accepts only real yyyy-mm-dd dates and swaps a reversed range", () => {
    expect(parseActivityFilter({ from: "2026-02-30" }).from).toBeNull();
    expect(parseActivityFilter({ from: "yesterday" }).from).toBeNull();
    const f = parseActivityFilter({ from: "2026-12-07", to: "2026-12-01" });
    expect([f.from, f.to]).toEqual(["2026-12-01", "2026-12-07"]);
  });

  it("trims and caps the search text, and clamps the page", () => {
    const f = parseActivityFilter({ q: `  ${"x".repeat(300)}  `, page: "-4" });
    expect(f.q).toHaveLength(200);
    expect(f.page).toBe(1);
    expect(parseActivityFilter({ page: "3" }).page).toBe(3);
    expect(parseActivityFilter({ page: "abc" }).page).toBe(1);
  });

  it("round-trips through the URL", () => {
    const f = parseActivityFilter({ source: "trello", type: ["card_created"], from: "2026-12-01", q: "login", page: "2" });
    const params = filterToSearchParams(f);
    expect(params.toString()).toBe("source=trello&type=card_created&from=2026-12-01&q=login&page=2");
    expect(parseActivityFilter(Object.fromEntries([...params.keys()].map((k) => [k, params.getAll(k)])))).toEqual(f);
  });

  it("makes the 'to' date inclusive", () => {
    const { start, end } = filterRange({ from: "2026-12-01", to: "2026-12-01" });
    expect(start?.toISOString()).toBe("2026-12-01T00:00:00.000Z");
    expect(end?.toISOString()).toBe("2026-12-02T00:00:00.000Z");
  });
});
