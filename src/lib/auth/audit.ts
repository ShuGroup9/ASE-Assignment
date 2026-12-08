/**
 * @file src/lib/auth/audit.ts
 * @description Append-only audit log; record() for every feature, queryAudit() for the admin audit page.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import "server-only";
import { and, count, desc, eq, gte, ilike, lt, type SQL } from "drizzle-orm";
import { db, type Database } from "@/db/client";
import { auditEvent, user, type AuditOutcome, type AuditSource, type UserRole } from "@/db/auth/schema";
import type { AuditLogRow } from "@/components/auth/AuditLogTable";
import { AUDIT_ACTIONS, type AuditAction } from "./config";

export interface AuditEventInput {
  action: AuditAction | (string & {});
  targetType: string;
  targetId?: string | null;
  outcome: AuditOutcome;
  source?: AuditSource;
}

export interface AuditActor {
  userId: string;
  role: UserRole;
}

/**
 * Write one audit entry. Only the whitelisted fields are copied,
 * so nothing else (i.e. passwords, tokens) can get in.
 * `database` is only for jobs and tests that bring their own client.
 */
export async function record(event: AuditEventInput, actor?: AuditActor | null, database: Database<"auth"> = db("auth")): Promise<void> {
  await database.insert(auditEvent).values({
    actorUserId: actor?.userId ?? null,
    actorRole: actor?.role ?? null,
    action: event.action.slice(0, 64),
    targetType: event.targetType.slice(0, 64),
    targetId: event.targetId?.slice(0, 200) ?? null,
    outcome: event.outcome,
    source: event.source ?? "S1",
  });
}

export interface AuditQuery {
  /** Part of the users email. */
  user?: string;
  action?: string;
  /** YYYY-MM-DD, UTC, inclusive. */
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}

// Query the audit log. Returns one page of audit entries, newest first.
export async function queryAudit(q: AuditQuery): Promise<{ rows: AuditLogRow[]; total: number }> {
  const where: SQL[] = [];
  if (q.user) where.push(ilike(user.email, `%${q.user.replace(/[\\%_]/g, "\\$&")}%`));
  if (q.action) where.push(eq(auditEvent.action, q.action));
  if (q.from) where.push(gte(auditEvent.occurredAt, new Date(`${q.from}T00:00:00Z`)));
  if (q.to) where.push(lt(auditEvent.occurredAt, new Date(Date.parse(`${q.to}T00:00:00Z`) + 86400000)));
  const filter = where.length ? and(...where) : undefined;

  const [rows, [{ total }]] = await Promise.all([
    db("auth")
      .select({
        id: auditEvent.id,
        occurredAt: auditEvent.occurredAt,
        email: user.email,
        role: auditEvent.actorRole,
        action: auditEvent.action,
        targetType: auditEvent.targetType,
        targetId: auditEvent.targetId,
        outcome: auditEvent.outcome,
      })
      .from(auditEvent)
      .leftJoin(user, eq(user.id, auditEvent.actorUserId))
      .where(filter)
      .orderBy(desc(auditEvent.occurredAt), desc(auditEvent.id))
      .limit(q.pageSize)
      .offset((Math.max(1, q.page) - 1) * q.pageSize),
    db("auth").select({ total: count() }).from(auditEvent).leftJoin(user, eq(user.id, auditEvent.actorUserId)).where(filter),
  ]);

  return {
    total,
    rows: rows.map((r) => ({
      id: r.id,
      occurredAt: r.occurredAt.toISOString(),
      user: r.email,
      role: r.role,
      action: r.action,
      target: r.targetId ? `${r.targetType} ${r.targetId}` : r.targetType,
      outcome: r.outcome,
    })),
  };
}

/** Actions for the audit filter */
export async function auditActions(): Promise<string[]> {
  const rows = await db("auth").selectDistinct({ action: auditEvent.action }).from(auditEvent);
  return [...new Set<string>([...AUDIT_ACTIONS, ...rows.map((r) => r.action)])].sort();
}
