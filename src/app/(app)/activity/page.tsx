/**
 * @file src/app/(app)/activity/page.tsx
 * @description /activity (students); the student's own filterable activity timeline (FR-08).
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import type { Metadata } from "next";
import Link from "next/link";
import ActivityTimeline from "@/components/s3/ActivityTimeline";
import { requirePageSession } from "@/lib/auth/session";
import { getActivity } from "@/lib/s3/activity";
import { parseActivityFilter } from "@/lib/s3/activity-filter";

export const metadata: Metadata = { title: "My activity" };

export default async function ActivityPage({ searchParams }: PageProps<"/activity">) {
  const { userId } = await requirePageSession();
  const filter = parseActivityFilter(await searchParams);
  const { items, total, page, pageSize } = await getActivity({ ...filter, studentIds: [userId] });

  return (
    <>
      <h1 className="mb-2">My activity</h1>
      <p className="mb-4">
        Everything collected from your connected tools, newest first. This is what your supervisor sees as your evidence.
      </p>
      <ActivityTimeline
        items={items.map((i) => ({ ...i, occurredAt: i.occurredAt.toISOString() }))}
        total={total}
        page={page}
        pageSize={pageSize}
        filter={filter}
        basePath="/activity"
        emptyMessage={
          <p>
            Nothing yet. <Link href="/connections">Connect GitHub or Trello</Link> to start recording your activity.
          </p>
        }
      />
    </>
  );
}
