/**
 * @file src/app/api/connections/[provider]/callback/route.ts
 * @description Where the tool sends the student back.
 *              GET (GitHub): ?code&state; swaps the code for a token, then back to /connections.
 *              POST (Trello): { token, state } from the /connections/trello/callback page (the token is in the
 *              URL fragment, which only the browser can read).
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { HttpError, json, withAuthErrors } from "@/lib/auth/http";
import { assertCsrf, requireRole } from "@/lib/auth/session";
import { getToolClient } from "@/lib/s3/clients";
import { completeConnection } from "@/lib/s3/connections";
import { consumeOAuthState, providerFrom, returnUrlFor } from "@/lib/s3/http";
import { TRELLO_SCOPES } from "@/lib/s3/clients/trello";

export async function GET(req: Request, ctx: RouteContext<"/api/connections/[provider]/callback">) {
  const provider = (await ctx.params).provider;
  const params = new URL(req.url).searchParams;
  const back = (query: string) => NextResponse.redirect(new URL(`/connections?${query}`, req.url), 303);
  if (provider !== "github") return back("error=invalid_request");

  try {
    const session = await requireRole(["student"], "/api/connections/github/callback");
    await consumeOAuthState("github", params.get("state"));
    // The student pressed "Cancel" on GitHub.
    if (params.get("error")) return back("error=cancelled&tool=github");
    const code = z.string().min(1).max(200).parse(params.get("code"));
    const client = getToolClient("github");
    if (!client.exchangeCode) throw new HttpError(500, "server_error");
    const tokens = await client.exchangeCode({ code, returnUrl: returnUrlFor("github") });
    await completeConnection(session, "github", tokens);
    return back("connected=github");
  } catch (err) {
    if (err instanceof HttpError && err.status === 401) return NextResponse.redirect(new URL("/sign-in", req.url), 303);
    const code = err instanceof HttpError ? err.code : "connect_failed";
    if (!(err instanceof HttpError)) console.error("[s3] GitHub connect failed:", err instanceof Error ? err.message : err);
    return back(`error=${encodeURIComponent(code)}&tool=github`);
  }
}

const trelloBody = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{16,256}$/),
  state: z.string().min(1).max(100),
});

export const POST = withAuthErrors(async (req: Request, ctx: RouteContext<"/api/connections/[provider]/callback">) => {
  const provider = providerFrom((await ctx.params).provider);
  if (provider !== "trello") throw new HttpError(405, "method_not_allowed");
  const session = await requireRole(["student"], "/api/connections/trello/callback");
  await assertCsrf(req, session);
  const { token, state } = trelloBody.parse(await req.json());
  await consumeOAuthState("trello", state);
  await completeConnection(session, "trello", { accessToken: token, scopes: TRELLO_SCOPES });
  return json({ ok: true, redirectTo: "/connections?connected=trello" });
});
