/**
 * @file src/app/(internal)/admin/audit/page.tsx
 * @description /admin/audit page (admin only); user/action/date filters from the URL and paged audit log.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import type { Metadata } from "next";
import AuditLogTable, { AUDIT_PAGE_SIZES } from "@/components/auth/AuditLogTable";
import { auditActions, queryAudit, record } from "@/lib/auth/audit";
import { requirePageSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Audit log" };

const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");
const isoDate = (value: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) ? value : "");

export default async function AdminAuditPage({ searchParams }: PageProps<"/admin/audit">) {
  const actor = await requirePageSession();
  const params = await searchParams;
  const actions = await auditActions();
  const action = first(params.action);
  const filters = {
    user: first(params.user).trim().slice(0, 200),
    action: actions.includes(action) ? action : "",
    from: isoDate(first(params.from)),
    to: isoDate(first(params.to)),
  };
  const requested = Number.parseInt(first(params.page), 10);
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;
  const size = Number(first(params.pageSize));
  const pageSize = AUDIT_PAGE_SIZES.find((s) => s === size) ?? AUDIT_PAGE_SIZES[0];

  const { rows: entries, total } = await queryAudit({ ...filters, page, pageSize });
  await record({ action: "AUDIT_VIEW", targetType: "audit_log", outcome: "success" }, actor);

  return (
    <AuditLogTable
      entries={entries}
      filters={filters}
      actions={actions}
      page={page}
      pageSize={pageSize}
      total={total}
    />
  );
}
