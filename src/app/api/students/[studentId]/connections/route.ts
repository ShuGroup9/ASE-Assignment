/**
 * @file src/app/api/students/[studentId]/connections/route.ts
 * @description For supervisors/admins (and the S2 delete workflow):
 *              GET a student's tool connection status; DELETE disconnects all their tools
 *              (deleting collected activity unless { deleteActivity: false }).
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import { z } from "zod";
import { forbiddenError, json, withAuthErrors } from "@/lib/auth/http";
import { record } from "@/lib/auth/audit";
import { assertCsrf, requireRole, type SessionInfo } from "@/lib/auth/session";
import { disconnectAllTools, getConnectionsFor } from "@/lib/s3/connections";
import { canViewStudent } from "@/lib/s3/teams";

async function authorise(session: SessionInfo, studentId: string, path: string) {
  if (!(await canViewStudent(session, studentId))) {
    await record({ action: "ACCESS", targetType: "route", targetId: path, outcome: "denied", source: "S3" }, session);
    throw forbiddenError();
  }
}

export const GET = withAuthErrors(async (_req: Request, ctx: RouteContext<"/api/students/[studentId]/connections">) => {
  const studentId = z.uuid().parse((await ctx.params).studentId);
  const path = `/api/students/${studentId}/connections`;
  const session = await requireRole(["supervisor", "admin"], path);
  await authorise(session, studentId, path);
  const connections = await getConnectionsFor([studentId]);
  return json({
    connections: connections.map((c) => ({
      provider: c.provider,
      status: c.status,
      account: c.externalAccountName,
      resource: c.resourceName,
      lastSyncedAt: c.lastSyncedAt,
      lastSyncStatus: c.lastSyncStatus,
    })),
  });
});

const body = z.object({ deleteActivity: z.boolean().default(true) });

export const DELETE = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/students/[studentId]/connections">) => {
  const studentId = z.uuid().parse((await ctx.params).studentId);
  const path = `/api/students/${studentId}/connections`;
  const session = await requireRole(["supervisor", "admin"], path);
  await assertCsrf(req, session);
  await authorise(session, studentId, path);
  const { deleteActivity } = body.parse(await req.json().catch(() => ({})));
  const results = await disconnectAllTools(studentId, { deleteActivity, actor: session });
  return json({ ok: true, results });
});
