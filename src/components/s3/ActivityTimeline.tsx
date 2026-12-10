/**
 * @file src/components/s3/ActivityTimeline.tsx
 * @description Filterable activity timeline (FR-08): filters in a GET form (so the URL holds them), items grouped
 *              by day, each labelled by source, and page links. No client JavaScript needed.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import Link from "next/link";
import { ACTIVITY_TYPES, TOOL_PROVIDERS, type ActivityType, type ToolProvider } from "@/db/engagement/schema";
import { filterToSearchParams, isFiltered, type ActivityFilter } from "@/lib/s3/activity-filter";
import { ACTIVITY_TYPE_LABELS, SOURCE_LABELS } from "@/lib/s3/providers";
import { dayKey, formatDateTime, formatDay } from "./format";

export interface ActivityItemView {
  id: string;
  source: ToolProvider;
  type: ActivityType;
  title: string;
  url: string | null;
  occurredAt: string;
  metadata: Record<string, string | number | boolean | null>;
}

export interface ActivityTimelineProps {
  items: ActivityItemView[];
  total: number;
  page: number;
  pageSize: number;
  filter: ActivityFilter;
  /** The page this timeline is on, for the form and page links. */
  basePath: string;
  /** Unique prefix for element ids (several timelines could share a page). */
  idPrefix?: string;
  /** Shown when there is no activity at all (not when filters hide everything). */
  emptyMessage?: React.ReactNode;
}

const SOURCE_TONE: Record<ToolProvider, string> = { github: "dark", trello: "info" };

function detail(item: ActivityItemView): string | null {
  const m = item.metadata;
  if (item.type === "card_moved" && m.to) return m.from ? `${m.from} → ${m.to}` : `to ${m.to}`;
  if (item.type === "pull_request" && m.state) return String(m.state);
  if (item.type === "commit" && m.sha) return String(m.sha);
  return null;
}

export function ActivityTimeline({ items, total, page, pageSize, filter, basePath, idPrefix = "timeline", emptyMessage }: ActivityTimelineProps) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const filtered = isFiltered(filter);
  const groups = new Map<string, ActivityItemView[]>();
  for (const item of items) {
    const key = dayKey(item.occurredAt);
    groups.set(key, [...(groups.get(key) ?? []), item]);
  }
  const pageHref = (p: number) => {
    const qs = filterToSearchParams({ ...filter, page: p }).toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  return (
    <div>
      <form method="get" action={basePath} className="card mb-4" role="search" aria-label="Filter activity">
        <div className="card-body">
          <div className="d-flex flex-wrap gap-4">
            <fieldset>
              <legend className="form-label fs-6">Source</legend>
              {TOOL_PROVIDERS.map((s) => (
                <div className="form-check" key={s}>
                  <input className="form-check-input" type="checkbox" name="source" value={s} id={`${idPrefix}-source-${s}`} defaultChecked={filter.sources.includes(s)} />
                  <label className="form-check-label" htmlFor={`${idPrefix}-source-${s}`}>{SOURCE_LABELS[s]}</label>
                </div>
              ))}
            </fieldset>
            <fieldset>
              <legend className="form-label fs-6">Type</legend>
              {ACTIVITY_TYPES.map((t) => (
                <div className="form-check" key={t}>
                  <input className="form-check-input" type="checkbox" name="type" value={t} id={`${idPrefix}-type-${t}`} defaultChecked={filter.types.includes(t)} />
                  <label className="form-check-label" htmlFor={`${idPrefix}-type-${t}`}>{ACTIVITY_TYPE_LABELS[t]}</label>
                </div>
              ))}
            </fieldset>
            <div className="d-flex flex-column gap-2">
              <div className="form-field">
                <label className="form-label" htmlFor={`${idPrefix}-from`}>From</label>
                <input className="form-control" type="date" name="from" id={`${idPrefix}-from`} defaultValue={filter.from ?? ""} />
              </div>
              <div className="form-field">
                <label className="form-label" htmlFor={`${idPrefix}-to`}>To</label>
                <input className="form-control" type="date" name="to" id={`${idPrefix}-to`} defaultValue={filter.to ?? ""} />
              </div>
            </div>
            <div className="form-field">
              <label className="form-label" htmlFor={`${idPrefix}-q`}>Search titles</label>
              <input className="form-control" type="search" name="q" id={`${idPrefix}-q`} defaultValue={filter.q} maxLength={200} />
            </div>
          </div>
          <div className="d-flex flex-wrap gap-2 mt-3">
            <button type="submit" className="btn-solid theme-primary">Apply filters</button>
            {filtered && <Link className="btn-outline theme-secondary" href={basePath}>Clear filters</Link>}
          </div>
        </div>
      </form>

      <p className="fs-sm" role="status">
        {total === 0 ? "No activity" : `${total} item${total === 1 ? "" : "s"}`}
        {filtered ? " match these filters" : ""}
        {pages > 1 ? `, page ${page} of ${pages}` : ""}.
      </p>

      {total === 0 && !filtered && emptyMessage}

      {[...groups.entries()].map(([day, dayItems]) => (
        <section key={day} className="mb-4" aria-labelledby={`${idPrefix}-day-${day}`}>
          <h2 className="h6 text-secondary" id={`${idPrefix}-day-${day}`}>{formatDay(day)}</h2>
          <ol className="list-group">
            {dayItems.map((item) => {
              const extra = detail(item);
              return (
                <li className="list-group-item d-flex flex-wrap align-items-start gap-2" key={item.id}>
                  <span className={`badge theme-${SOURCE_TONE[item.source]}`}>{SOURCE_LABELS[item.source]}</span>
                  <span className="badge theme-secondary">{ACTIVITY_TYPE_LABELS[item.type]}</span>
                  <span className="flex-grow-1 text-break">
                    {item.url ? (
                      <a href={item.url} target="_blank" rel="noopener noreferrer">
                        {item.title}
                        <span className="visually-hidden"> (opens in {SOURCE_LABELS[item.source]})</span>
                      </a>
                    ) : (
                      item.title
                    )}
                    {extra && <span className="d-block fs-sm text-secondary">{extra}</span>}
                  </span>
                  <time className="fs-sm text-secondary" dateTime={item.occurredAt}>{formatDateTime(item.occurredAt)}</time>
                </li>
              );
            })}
          </ol>
        </section>
      ))}

      {pages > 1 && (
        <nav aria-label="Activity pages">
          <ul className="pagination">
            <li className={`page-item${page <= 1 ? " disabled" : ""}`}>
              {page > 1 ? <Link className="page-link" href={pageHref(page - 1)}>Newer</Link> : <span className="page-link">Newer</span>}
            </li>
            <li className="page-item active" aria-current="page">
              <span className="page-link">{page}</span>
            </li>
            <li className={`page-item${page >= pages ? " disabled" : ""}`}>
              {page < pages ? <Link className="page-link" href={pageHref(page + 1)}>Older</Link> : <span className="page-link">Older</span>}
            </li>
          </ul>
        </nav>
      )}
    </div>
  );
}

export default ActivityTimeline;
