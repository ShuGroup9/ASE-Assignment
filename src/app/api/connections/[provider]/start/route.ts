/**
 * @file src/app/api/connections/[provider]/start/route.ts
 * @description GET; sends the student to GitHub/Trello to grant access. Needs consent first.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import { NextResponse } from "next/server";
import { HttpError, withAuthErrors } from "@/lib/auth/http";
import { requireRole } from "@/lib/auth/session";
import { getToolClient, isToolConfigured } from "@/lib/s3/clients";
import { hasCurrentConsent } from "@/lib/s3/connections";
import { issueOAuthState, providerFrom, returnUrlFor } from "@/lib/s3/http";

export const GET = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/connections/[provider]/start">) => {
  const provider = providerFrom((await ctx.params).provider);
  const session = await requireRole(["student"], `/api/connections/${provider}/start`);
  const back = (error: string) => NextResponse.redirect(new URL(`/connections?error=${error}&tool=${provider}`, req.url), 303);

  if (!isToolConfigured(provider)) return back("not_configured");
  if (!(await hasCurrentConsent(session.userId, provider))) return back("consent_required");

  const state = await issueOAuthState(provider);
  const url = getToolClient(provider).authorizeUrl({ state, returnUrl: returnUrlFor(provider) });
  if (!/^https?:\/\//.test(url)) throw new HttpError(500, "server_error");
  return NextResponse.redirect(url, 303);
});
