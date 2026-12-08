/**
 * @file src/lib/s3/clients/github.ts
 * @description GitHub client: OAuth web flow, account and repository lookup, and the student's commits and
 *              pull requests in the team repository, mapped to the common activity format.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 * @see https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps
 */

import type { FetchedActivity, ToolClient } from "../types";
import { ToolRequestError } from "../types";
import { type Fetch, request, requestJson } from "./http";

const API = "https://api.github.com";
/** read:user for the login, repo so private team repositories can be read. */
export const GITHUB_SCOPES = ["read:user", "repo"];
/** Stop after this many pages (100 items each) per sync, so one huge repo can't stall the sync. */
const MAX_PAGES = 10;

export interface GitHubCommit {
  sha: string;
  html_url: string;
  commit: { message: string; author: { date: string } | null };
}

export interface GitHubPull {
  id: number;
  number: number;
  title: string;
  html_url: string;
  state: string;
  created_at: string;
  updated_at: string;
  merged_at: string | null;
  user: { login: string } | null;
}

export function mapGitHubCommit(c: GitHubCommit): FetchedActivity {
  const [subject] = c.commit.message.split("\n");
  return {
    source: "github",
    type: "commit",
    externalId: `commit:${c.sha}`,
    title: subject.slice(0, 300) || "(no message)",
    url: c.html_url,
    occurredAt: new Date(c.commit.author?.date ?? Date.now()),
    metadata: { sha: c.sha.slice(0, 12) },
  };
}

export function mapGitHubPull(p: GitHubPull): FetchedActivity {
  return {
    source: "github",
    type: "pull_request",
    externalId: `pr:${p.id}`,
    title: `#${p.number} ${p.title}`.slice(0, 300),
    url: p.html_url,
    occurredAt: new Date(p.created_at),
    metadata: { number: p.number, state: p.merged_at ? "merged" : p.state, mergedAt: p.merged_at },
  };
}

/** The URL of the next page from a GitHub Link header, if any. */
export function nextPageUrl(link: string | null): string | null {
  const match = link?.split(",").find((part) => part.includes('rel="next"'))?.match(/<([^>]+)>/);
  return match?.[1] ?? null;
}

export function createGitHubClient(options: { clientId?: string; clientSecret?: string; fetch?: Fetch }): ToolClient {
  const fetchImpl = options.fetch ?? fetch;
  const credentials = () => {
    if (!options.clientId || !options.clientSecret) {
      throw new ToolRequestError("GitHub is not configured (set GITHUB_CLIENT_ID and GITHUB_CLIENT_SECRET)");
    }
    return { clientId: options.clientId, clientSecret: options.clientSecret };
  };
  const api = (token: string) => ({
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "EngageTrack",
    },
  });

  async function* pages<T>(url: string, token: string): AsyncGenerator<T[]> {
    let next: string | null = url;
    for (let page = 0; next && page < MAX_PAGES; page++) {
      const response = await request(fetchImpl, next, api(token));
      yield (await response.json()) as T[];
      next = nextPageUrl(response.headers.get("link"));
    }
  }

  return {
    provider: "github",

    authorizeUrl({ state, returnUrl }) {
      const url = new URL("https://github.com/login/oauth/authorize");
      url.search = new URLSearchParams({
        client_id: credentials().clientId,
        redirect_uri: returnUrl,
        scope: GITHUB_SCOPES.join(" "),
        state,
        allow_signup: "false",
      }).toString();
      return url.toString();
    },

    async exchangeCode({ code, returnUrl }) {
      const { clientId, clientSecret } = credentials();
      const body = await requestJson<{ access_token?: string; scope?: string; error?: string }>(
        fetchImpl,
        "https://github.com/login/oauth/access_token",
        {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({ client_id: clientId, client_secret: clientSecret, code, redirect_uri: returnUrl }),
        },
      );
      if (!body.access_token) throw new ToolRequestError(`GitHub refused the sign-in (${body.error ?? "no token"})`);
      return { accessToken: body.access_token, scopes: body.scope ? body.scope.split(/[\s,]+/).filter(Boolean) : GITHUB_SCOPES };
    },

    async getAccount(token) {
      const me = await requestJson<{ id: number; login: string }>(fetchImpl, `${API}/user`, api(token));
      return { id: String(me.id), name: me.login };
    },

    async listResources(token) {
      const repos: { id: string; name: string }[] = [];
      const url = `${API}/user/repos?per_page=100&sort=updated&affiliation=owner,collaborator,organization_member`;
      for await (const page of pages<{ full_name: string }>(url, token)) {
        repos.push(...page.map((r) => ({ id: r.full_name, name: r.full_name })));
        if (repos.length >= 300) break;
      }
      return repos;
    },

    async fetchActivity({ accessToken, account, resourceId, since }) {
      if (!/^[\w.-]+\/[\w.-]+$/.test(resourceId)) throw new ToolRequestError("Invalid repository name");
      const items: FetchedActivity[] = [];

      const commits = new URL(`${API}/repos/${resourceId}/commits`);
      commits.search = new URLSearchParams({ author: account.name, per_page: "100" }).toString();
      if (since) commits.searchParams.set("since", since.toISOString());
      for await (const page of pages<GitHubCommit>(commits.toString(), accessToken)) {
        items.push(...page.map(mapGitHubCommit));
      }

      // Pulls can't be filtered by author or date in the API; newest-updated first, stop once older than `since`.
      const pulls = `${API}/repos/${resourceId}/pulls?state=all&sort=updated&direction=desc&per_page=100`;
      for await (const page of pages<GitHubPull>(pulls, accessToken)) {
        for (const p of page) {
          if (p.user?.login.toLowerCase() === account.name.toLowerCase()) items.push(mapGitHubPull(p));
        }
        const oldest = page.at(-1);
        if (since && oldest && new Date(oldest.updated_at) < since) break;
      }
      return items;
    },

    async revoke(token) {
      const { clientId, clientSecret } = credentials();
      const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
      await request(fetchImpl, `${API}/applications/${clientId}/grant`, {
        method: "DELETE",
        headers: { Accept: "application/vnd.github+json", Authorization: `Basic ${basic}`, "User-Agent": "EngageTrack" },
        body: JSON.stringify({ access_token: token }),
      });
    },
  };
}
