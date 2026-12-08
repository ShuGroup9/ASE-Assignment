/**
 * @file src/app/api/students/[studentId]/activity/route.ts
 * @description GET; one student's activity in the common format, with the timeline filters
 *              (?source=&type=&from=&to=&q=&page=). Students may read their own; supervisors their team's.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import { z } from "zod";
import { forbiddenError, json, withAuthErrors } from "@/lib/auth/http";
import { record } from "@/lib/auth/audit";
import { requireSession } from "@/lib/auth/session";
import { getActivity } from "@/lib/s3/activity";
import { parseActivityFilter } from "@/lib/s3/activity-filter";
import { canViewStudent } from "@/lib/s3/teams";

export const GET = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/students/[studentId]/activity">) => {
  const studentId = z.uuid().parse((await ctx.params).studentId);
  const session = await requireSession();
  if (!(await canViewStudent(session, studentId))) {
    await record({ action: "ACCESS", targetType: "route", targetId: `/api/students/${studentId}/activity`, outcome: "denied", source: "S3" }, session);
    throw forbiddenError();
  }
  const url = new URL(req.url);
  const filter = parseActivityFilter(Object.fromEntries([...url.searchParams.keys()].map((k) => [k, url.searchParams.getAll(k)])));
  return json(await getActivity({ ...filter, studentIds: [studentId] }));
});
