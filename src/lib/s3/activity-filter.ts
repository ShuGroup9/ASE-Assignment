/**
 * @file src/lib/s3/activity-filter.ts
 * @description Timeline filters (FR-08) read from and written to the URL, so a filtered view can be bookmarked.
 *              Pure; shared by pages and the filter form.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import { ACTIVITY_TYPES, TOOL_PROVIDERS, type ActivityType, type ToolProvider } from "@/db/engagement/schema";

export interface ActivityFilter {
  sources: ToolProvider[];
  types: ActivityType[];
  /** Inclusive, yyyy-mm-dd (UTC). */
  from: string | null;
  to: string | null;
  q: string;
  page: number;
}

export const EMPTY_FILTER: ActivityFilter = { sources: [], types: [], from: null, to: null, q: "", page: 1 };

type Params = Record<string, string | string[] | undefined>;

const all = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value : value ? [value] : []).flatMap((v) => v.split(",")).map((v) => v.trim());

const isoDate = (value: string | string[] | undefined) => {
  const v = Array.isArray(value) ? value[0] : value;
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : v;
};

/** Unknown values are dropped rather than rejected: a stale bookmark still shows something. */
export function parseActivityFilter(params: Params): ActivityFilter {
  const sources = [...new Set(all(params.source))].filter((s): s is ToolProvider => (TOOL_PROVIDERS as readonly string[]).includes(s));
  const types = [...new Set(all(params.type))].filter((t): t is ActivityType => (ACTIVITY_TYPES as readonly string[]).includes(t));
  let from = isoDate(params.from);
  let to = isoDate(params.to);
  if (from && to && from > to) [from, to] = [to, from];
  const q = (Array.isArray(params.q) ? params.q[0] : (params.q ?? "")).trim().slice(0, 200);
  const page = Math.min(Math.max(Number.parseInt(String(Array.isArray(params.page) ? params.page[0] : params.page ?? "1"), 10) || 1, 1), 1000);
  return { sources, types, from, to, q, page };
}

export function filterToSearchParams(filter: Partial<ActivityFilter>): URLSearchParams {
  const p = new URLSearchParams();
  filter.sources?.forEach((s) => p.append("source", s));
  filter.types?.forEach((t) => p.append("type", t));
  if (filter.from) p.set("from", filter.from);
  if (filter.to) p.set("to", filter.to);
  if (filter.q) p.set("q", filter.q);
  if (filter.page && filter.page > 1) p.set("page", String(filter.page));
  return p;
}

/** [start, end) instants for the from/to dates. */
export function filterRange(filter: Pick<ActivityFilter, "from" | "to">): { start: Date | null; end: Date | null } {
  return {
    start: filter.from ? new Date(`${filter.from}T00:00:00Z`) : null,
    end: filter.to ? new Date(new Date(`${filter.to}T00:00:00Z`).getTime() + 86400000) : null,
  };
}

export const isFiltered = (f: ActivityFilter) => f.sources.length > 0 || f.types.length > 0 || !!f.from || !!f.to || !!f.q;
