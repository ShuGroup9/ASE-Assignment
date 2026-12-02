/**
 * @file src/app/api/admin/audit/route.ts
 * @description GET /api/admin/audit?user=&action=&from=&to=&page=&pageSize=; admin-only audit log search, newest first.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import { z } from "zod";
import { queryAudit, record } from "@/lib/auth/audit";
import { json, withAuthErrors } from "@/lib/auth/http";
import { requireRole } from "@/lib/auth/session";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => !Number.isNaN(Date.parse(s)));

const query = z.object({
  user: z.string().trim().max(200).optional(),
  action: z.string().max(64).optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().pipe(z.union([z.literal(50), z.literal(100), z.literal(200)])).default(50),
});

export const GET = withAuthErrors(async (req: Request) => {
  const url = new URL(req.url);
  const actor = await requireRole(["admin"], url.pathname);
  const q = query.parse(Object.fromEntries(url.searchParams));
  const { rows, total } = await queryAudit(q);
  await record({ action: "AUDIT_VIEW", targetType: "audit_log", outcome: "success" }, actor);
  return json({ rows, total, page: q.page, pages: Math.max(1, Math.ceil(total / q.pageSize)) });
});
