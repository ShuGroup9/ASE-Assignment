/**
 * @file src/app/api/connections/[provider]/resources/route.ts
 * @description GET lists the repositories/boards the student can link; PUT links one to the chosen team and runs the first sync.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import { z } from "zod";
import { json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";
import { linkResource, listResources } from "@/lib/s3/connections";
import { providerFrom } from "@/lib/s3/http";
import { syncConnection } from "@/lib/s3/sync";

export const GET = withAuthErrors(async (_req: Request, ctx: RouteContext<"/api/connections/[provider]/resources">) => {
  const provider = providerFrom((await ctx.params).provider);
  const session = await requireRole(["student"], `/api/connections/${provider}/resources`);
  return json({ resources: await listResources(session.userId, provider) });
});

const body = z.object({ resourceId: z.string().trim().min(1).max(200), teamId: z.number().int().positive().optional() });

export const PUT = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/connections/[provider]/resources">) => {
  const provider = providerFrom((await ctx.params).provider);
  const session = await requireRole(["student"], `/api/connections/${provider}/resources`);
  await assertCsrf(req, session);
  const { resourceId, teamId } = body.parse(await req.json());
  const connection = await linkResource(session, provider, resourceId, teamId);
  const sync = await syncConnection(connection.id, "initial");
  return json({ ok: true, sync });
});
