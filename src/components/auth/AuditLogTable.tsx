/**
 * @file src/components/auth/AuditLogTable.tsx
 * @description Audit log results; Showing action summary,
 *              table (time UTC, user, role, action, target, outcome).
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import Link from "next/link";
import type { AuditOutcome, UserRole } from "@/db/auth/schema";
import { ROLE_LABELS } from "./roles";

/** Page sizes the admin can pick; the first is the default and is left out of URLs. */
export const AUDIT_PAGE_SIZES = [50, 100, 200] as const;

export interface AuditLogRow {
  id: number;
  /** ISO timestamp. */
  occurredAt: string;
  /** Short username*/
  user: string | null;
  role: UserRole | null;
  action: string;
  target: string | null;
  outcome: AuditOutcome;
}

export interface AuditLogFilters {
  user: string;
  action: string;
  /** yyyy-mm-dd, as sent by <input type="date">. */
  from: string;
  to: string;
}

export interface AuditLogTableProps {
  entries: AuditLogRow[];
  filters: AuditLogFilters;
  /** Actions offered in the filter. */
  actions: readonly string[];
  page: number;
  pageSize: number;
  total: number;
  /** Path the filter form and page links point at. */
  basePath?: string;
}

const OUTCOME_LABELS: Record<AuditOutcome, string> = { success: "Success", denied: "Denied", locked: "Locked" };

const formatUtc = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
    .format(new Date(iso))
    .replace(",", "");

export function AuditLogTable({
  entries,
  filters,
  actions,
  page,
  pageSize,
  total,
  basePath = "/admin/audit",
}: AuditLogTableProps) {
  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const first = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const last = Math.min(page * pageSize, total);

  const pageHref = (target: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    if (pageSize !== AUDIT_PAGE_SIZES[0]) params.set("pageSize", String(pageSize));
    if (target > 1) params.set("page", String(target));
    const query = params.toString();
    return query ? `${basePath}?${query}` : basePath;
  };

  return (
    <>
      <h1 className="mb-4">Audit log</h1>
      <form method="get" action={basePath} className="filter-bar mb-4" role="search">
        <div className="form-field filter-grow">
          <label className="form-label" htmlFor="audit-user">User</label>
          <input
            id="audit-user"
            className="form-control"
            type="search"
            name="user"
            defaultValue={filters.user}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <div className="form-field filter-select">
          <label className="form-label" htmlFor="audit-action">Action</label>
          <select id="audit-action" className="form-control" name="action" defaultValue={filters.action}>
            <option value="">All actions</option>
            {actions.map((action) => (
              <option key={action} value={action}>{action}</option>
            ))}
          </select>
        </div>
        <div className="form-field filter-date">
          <label className="form-label" htmlFor="audit-from">From</label>
          <input id="audit-from" className="form-control" type="date" name="from" defaultValue={filters.from} />
        </div>
        <div className="form-field filter-date">
          <label className="form-label" htmlFor="audit-to">To</label>
          <input id="audit-to" className="form-control" type="date" name="to" defaultValue={filters.to} />
        </div>
        <div className="form-field filter-date">
          <label className="form-label" htmlFor="audit-page-size">Per page</label>
          <select id="audit-page-size" className="form-control" name="pageSize" defaultValue={String(pageSize)}>
            {AUDIT_PAGE_SIZES.map((size) => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-solid theme-primary">Apply filters</button>
      </form>

      <p id="audit-summary" aria-live="polite">
        {total === 0 ? "Showing 0 entries" : `Showing ${first}-${last} of ${total} entries, newest first`}
      </p>

      <div className="table-responsive table-card mb-4">
        <table className="table md:table-stacked align-middle" aria-describedby="audit-summary">
          <thead>
            <tr>
              <th scope="col">Time (UTC)</th>
              <th scope="col">User</th>
              <th scope="col">Role</th>
              <th scope="col">Action</th>
              <th scope="col">Target</th>
              <th scope="col">Outcome</th>
            </tr>
          </thead>
          <tbody>
            {entries.length === 0 ? (
              <tr>
                <td colSpan={6}>No entries match these filters.</td>
              </tr>
            ) : null}
            {entries.map((entry) => (
              <tr key={entry.id}>
                <td data-cell="Time (UTC)">
                  <time dateTime={entry.occurredAt}>{formatUtc(entry.occurredAt)}</time>
                </td>
                <td data-cell="User">{entry.user ?? "-"}</td>
                <td data-cell="Role">{entry.role ? ROLE_LABELS[entry.role] : "-"}</td>
                <td data-cell="Action">{entry.action}</td>
                <td data-cell="Target" className="text-break">{entry.target ?? "-"}</td>
                <td data-cell="Outcome">
                  <span className="d-inline-flex align-items-center gap-2">
                    {entry.outcome === "success" ? <CheckIcon /> : <CrossIcon />}
                    {OUTCOME_LABELS[entry.outcome]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {pageCount > 1 ? (
        <nav aria-label="Audit log pages">
          <ul className="pagination">
            <li className={`page-item${page > 1 ? "" : " disabled"}`}>
              {page > 1 ? (
                <Link className="page-link" href={pageHref(page - 1)}>Previous</Link>
              ) : (
                <span className="page-link">Previous</span>
              )}
            </li>
            {Array.from({ length: pageCount }, (_, i) => i + 1).map((item) => (
              <li key={item} className={`page-item${item === page ? " active" : ""}`}>
                <Link className="page-link" href={pageHref(item)} aria-current={item === page ? "page" : undefined}>
                  {item}
                </Link>
              </li>
            ))}
            <li className={`page-item${page < pageCount ? "" : " disabled"}`}>
              {page < pageCount ? (
                <Link className="page-link" href={pageHref(page + 1)}>Next</Link>
              ) : (
                <span className="page-link">Next</span>
              )}
            </li>
          </ul>
        </nav>
      ) : null}
    </>
  );
}

export default AuditLogTable;

const CheckIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" className="bi bi-check"
       viewBox="0 0 16 16">
    <path
      d="M10.97 4.97a.75.75 0 0 1 1.07 1.05l-3.99 4.99a.75.75 0 0 1-1.08.02L4.324 8.384a.75.75 0 1 1 1.06-1.06l2.094 2.093 3.473-4.425z"/>
  </svg>
);

const CrossIcon = () => (
  <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" fill="currentColor" className="bi bi-x"
       viewBox="0 0 16 16">
    <path
      d="M4.646 4.646a.5.5 0 0 1 .708 0L8 7.293l2.646-2.647a.5.5 0 0 1 .708.708L8.707 8l2.647 2.646a.5.5 0 0 1-.708.708L8 8.707l-2.646 2.647a.5.5 0 0 1-.708-.708L7.293 8 4.646 5.354a.5.5 0 0 1 0-.708"/>
  </svg>
);
