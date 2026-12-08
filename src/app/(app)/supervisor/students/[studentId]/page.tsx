/**
 * @file src/app/(app)/supervisor/students/[studentId]/page.tsx
 * @description Student evidence view (supervisors); totals, tool status and the filterable timeline for one
 *              student in one of the supervisor's teams.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import type { Metadata } from "next";
import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import { z } from "zod";
import ActivityTimeline from "@/components/s3/ActivityTimeline";
import EvidenceSummary from "@/components/s3/EvidenceSummary";
import { record } from "@/lib/auth/audit";
import { requirePageSession } from "@/lib/auth/session";
import { getActivity, getActivitySummary } from "@/lib/s3/activity";
import { parseActivityFilter } from "@/lib/s3/activity-filter";
import { getConnectionsFor } from "@/lib/s3/connections";
import { canViewStudent, getStudent } from "@/lib/s3/teams";

export const metadata: Metadata = { title: "Student evidence" };

export default async function StudentEvidencePage({ params, searchParams }: PageProps<"/supervisor/students/[studentId]">) {
  const session = await requirePageSession();
  const parsed = z.uuid().safeParse((await params).studentId);
  if (!parsed.success) notFound();
  const studentId = parsed.data;

  if (!(await canViewStudent(session, studentId))) {
    await record({ action: "ACCESS", targetType: "page", targetId: `/supervisor/students/${studentId}`, outcome: "denied", source: "S3" }, session);
    forbidden();
  }
  const student = await getStudent(studentId);
  if (!student) notFound();

  const basePath = `/supervisor/students/${studentId}`;
  const filter = parseActivityFilter(await searchParams);
  const now = new Date();
  const [timeline, last7, last28, connections] = await Promise.all([
    getActivity({ ...filter, studentIds: [studentId] }),
    getActivitySummary({ studentIds: [studentId], days: 7 }, now),
    getActivitySummary({ studentIds: [studentId], days: 28 }, now),
    getConnectionsFor([studentId]),
  ]);

  return (
    <>
      <nav aria-label="Breadcrumb" className="mb-2">
        <Link href="/supervisor/students">Student evidence</Link>
      </nav>
      <h1 className="mb-4">{student.displayName}</h1>
      <EvidenceSummary
        now={now}
        periods={[
          { label: "Last 7 days", ...last7[0] },
          { label: "Last 28 days", ...last28[0] },
        ]}
        connections={connections.map((c) => ({
          provider: c.provider,
          status: c.status,
          resourceName: c.resourceName,
          lastSyncedAt: c.lastSyncedAt?.toISOString() ?? null,
        }))}
      />
      <h2 className="h4 mb-3">Timeline</h2>
      <ActivityTimeline
        items={timeline.items.map((i) => ({ ...i, occurredAt: i.occurredAt.toISOString() }))}
        total={timeline.total}
        page={timeline.page}
        pageSize={timeline.pageSize}
        filter={filter}
        basePath={basePath}
        emptyMessage={<p>No activity has been collected for this student yet.</p>}
      />
    </>
  );
}
