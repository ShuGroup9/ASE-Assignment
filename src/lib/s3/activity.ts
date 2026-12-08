/**
 * @file src/lib/s3/activity.ts
 * @description The common activity format, and how other slices read it:
 *              getActivity for timelines and evidence (S3, S4), getActivitySummary for alert counts (S2).
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import "server-only";
import { and, count, desc, eq, gte, ilike, inArray, lt, type SQL } from "drizzle-orm";
import { db } from "@/db/client";
import { activityEvent, type ActivityType, type ToolProvider } from "@/db/engagement/schema";
import { filterRange, type ActivityFilter } from "./activity-filter";

/** One piece of activity, whatever tool it came from. */
export interface ActivityEvent {
  id: string;
  studentId: string;
  teamId: number;
  projectId: number;
  source: ToolProvider;
  type: ActivityType;
  title: string;
  url: string | null;
  occurredAt: Date;
  metadata: Record<string, string | number | boolean | null>;
}

export interface ActivityQuery extends Partial<Omit<ActivityFilter, "page">> {
  studentIds?: string[];
  teamId?: number;
  projectId?: number;
  page?: number;
  pageSize?: number;
}

export const ACTIVITY_PAGE_SIZE = 50;

function conditions(q: ActivityQuery): SQL | undefined {
  const where: SQL[] = [];
  if (q.studentIds) where.push(inArray(activityEvent.studentId, q.studentIds.length ? q.studentIds : ["00000000-0000-0000-0000-000000000000"]));
  if (q.teamId !== undefined) where.push(eq(activityEvent.teamId, q.teamId));
  if (q.projectId !== undefined) where.push(eq(activityEvent.projectId, q.projectId));
  if (q.sources?.length) where.push(inArray(activityEvent.source, q.sources));
  if (q.types?.length) where.push(inArray(activityEvent.type, q.types));
  const { start, end } = filterRange({ from: q.from ?? null, to: q.to ?? null });
  if (start) where.push(gte(activityEvent.occurredAt, start));
  if (end) where.push(lt(activityEvent.occurredAt, end));
  if (q.q) where.push(ilike(activityEvent.title, `%${q.q.replace(/[\\%_]/g, "\\$&")}%`));
  return where.length ? and(...where) : undefined;
}

/** Newest first, paged. Callers must check the viewer may see these students. */
export async function getActivity(q: ActivityQuery): Promise<{ items: ActivityEvent[]; total: number; page: number; pageSize: number }> {
  const pageSize = Math.min(q.pageSize ?? ACTIVITY_PAGE_SIZE, 200);
  const page = Math.max(q.page ?? 1, 1);
  const where = conditions(q);
  const [items, [{ total }]] = await Promise.all([
    db("engagement")
      .select({
        id: activityEvent.id,
        studentId: activityEvent.studentId,
        teamId: activityEvent.teamId,
        projectId: activityEvent.projectId,
        source: activityEvent.source,
        type: activityEvent.type,
        title: activityEvent.title,
        url: activityEvent.url,
        occurredAt: activityEvent.occurredAt,
        metadata: activityEvent.metadata,
      })
      .from(activityEvent)
      .where(where)
      .orderBy(desc(activityEvent.occurredAt), desc(activityEvent.id))
      .limit(pageSize)
      .offset((page - 1) * pageSize),
    db("engagement").select({ total: count() }).from(activityEvent).where(where),
  ]);
  return { items, total, page, pageSize };
}

export interface StudentActivitySummary {
  studentId: string;
  total: number;
  bySource: Record<ToolProvider, number>;
  byType: Record<ActivityType, number>;
}

const emptySummary = (studentId: string): StudentActivitySummary => ({
  studentId,
  total: 0,
  bySource: { github: 0, trello: 0 },
  byType: { commit: 0, pull_request: 0, card_created: 0, card_moved: 0, card_comment: 0 },
});

/**
 * Counts per student over the last `days` days. For S2: e.g. `summary.byType.commit` replaces demo_activity.commits.
 * Pass `studentIds` to get a zero row for students with no activity.
 */
export async function getActivitySummary(
  q: { teamId?: number; projectId?: number; studentIds?: string[]; days: number },
  now = new Date(),
): Promise<StudentActivitySummary[]> {
  const where = conditions({ teamId: q.teamId, projectId: q.projectId, studentIds: q.studentIds });
  const rows = await db("engagement")
    .select({ studentId: activityEvent.studentId, source: activityEvent.source, type: activityEvent.type, n: count() })
    .from(activityEvent)
    .where(and(where, gte(activityEvent.occurredAt, new Date(now.getTime() - q.days * 86400000)), lt(activityEvent.occurredAt, now)))
    .groupBy(activityEvent.studentId, activityEvent.source, activityEvent.type);

  const byStudent = new Map<string, StudentActivitySummary>((q.studentIds ?? []).map((id) => [id, emptySummary(id)]));
  for (const r of rows) {
    const s = byStudent.get(r.studentId) ?? emptySummary(r.studentId);
    s.total += r.n;
    s.bySource[r.source] += r.n;
    s.byType[r.type] += r.n;
    byStudent.set(r.studentId, s);
  }
  return [...byStudent.values()];
}
