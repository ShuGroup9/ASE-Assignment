/**
 * @file src/app/(internal)/admin/audit/page.tsx
 * @description /admin/audit page (admin only); user/action/date filters from the URL and paged audit log.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import type { Metadata } from "next";
import AuditLogTable, { type AuditLogRow } from "@/components/auth/AuditLogTable";

export const metadata: Metadata = { title: "Audit log" };

const PAGE_SIZE = 50;

// TODO(auth): add the actual audit action names.
const AUDIT_ACTIONS = [
  "SIGN_IN",
  "SIGN_OUT"
] as const;

const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
const isoDate = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "");

export default async function AdminAuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const params = await searchParams;
  const action = first(params.action);
  const filters = {
    user: first(params.user).trim().slice(0, 200),
    action: (AUDIT_ACTIONS as readonly string[]).includes(action) ? action : "",
    from: isoDate(first(params.from)),
    to: isoDate(first(params.to)),
  };
  const requested = Number.parseInt(first(params.page), 10);
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;

  // TODO(auth): require an admin session and load this page of entries (newest first) plus the total count.
  const entries: AuditLogRow[] = [];
  const total = 0;

  return (
    <AuditLogTable
      entries={entries}
      filters={filters}
      actions={AUDIT_ACTIONS}
      page={page}
      pageSize={PAGE_SIZE}
      total={total}
    />
  );
}
