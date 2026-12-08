/**
 * @file tests/unit/s3/github-client.test.ts
 * @description GitHub client; authorize URL, mapping to the common format, paging and errors (fetch is faked).
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */
import { describe, expect, it, vi } from "vitest";
import { createGitHubClient, mapGitHubCommit, mapGitHubPull, nextPageUrl, type GitHubPull } from "@/lib/s3/clients/github";
import { ToolAuthError, ToolRequestError } from "@/lib/s3/types";

const jsonResponse = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { status: 200, headers: { "content-type": "application/json", ...init.headers }, ...init });

const pull = (over: Partial<GitHubPull>): GitHubPull => ({
  id: 1,
  number: 7,
  title: "Add login",
  html_url: "https://github.com/o/r/pull/7",
  state: "closed",
  created_at: "2026-12-01T10:00:00Z",
  updated_at: "2026-12-02T10:00:00Z",
  merged_at: "2026-12-02T10:00:00Z",
  user: { login: "alice" },
  ...over,
});

describe("GitHub mapping", () => {
  it("maps a commit to its first message line, labelled github", () => {
    expect(
      mapGitHubCommit({
        sha: "abcdef1234567890",
        html_url: "https://github.com/o/r/commit/abc",
        commit: { message: "feat: login\n\nlong body", author: { date: "2026-12-01T09:00:00Z" } },
      }),
    ).toEqual({
      source: "github",
      type: "commit",
      externalId: "commit:abcdef1234567890",
      title: "feat: login",
      url: "https://github.com/o/r/commit/abc",
      occurredAt: new Date("2026-12-01T09:00:00Z"),
      metadata: { sha: "abcdef123456" },
    });
  });

  it("maps a pull request and marks merged ones", () => {
    const mapped = mapGitHubPull(pull({}));
    expect(mapped).toMatchObject({ type: "pull_request", externalId: "pr:1", title: "#7 Add login" });
    expect(mapped.metadata.state).toBe("merged");
    expect(mapGitHubPull(pull({ merged_at: null, state: "open" })).metadata.state).toBe("open");
  });

  it("reads the next page from a Link header", () => {
    expect(nextPageUrl('<https://api.github.com/x?page=2>; rel="next", <https://api.github.com/x?page=5>; rel="last"')).toBe(
      "https://api.github.com/x?page=2",
    );
    expect(nextPageUrl('<https://api.github.com/x?page=1>; rel="prev"')).toBeNull();
    expect(nextPageUrl(null)).toBeNull();
  });
});

describe("GitHub client", () => {
  it("builds the authorize URL with state, scopes and return URL", () => {
    const client = createGitHubClient({ clientId: "cid", clientSecret: "secret", fetch: vi.fn() });
    const url = new URL(client.authorizeUrl({ state: "s1", returnUrl: "https://app/cb" }));
    expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ client_id: "cid", state: "s1", redirect_uri: "https://app/cb", scope: "read:user repo" });
  });

  it("refuses to start without credentials", () => {
    expect(() => createGitHubClient({}).authorizeUrl({ state: "s", returnUrl: "https://app/cb" })).toThrow(ToolRequestError);
  });

  it("fetches the student's commits and only their pull requests, following pages", async () => {
    const fetchMock = vi.fn(async (input: string | URL | Request, _init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/commits") && !url.includes("page=2")) {
        return jsonResponse(
          [{ sha: "a1", html_url: "u1", commit: { message: "one", author: { date: "2026-12-05T00:00:00Z" } } }],
          { headers: { link: `<${url}&page=2>; rel="next"` } },
        );
      }
      if (url.includes("/commits")) {
        return jsonResponse([{ sha: "a2", html_url: "u2", commit: { message: "two", author: { date: "2026-12-04T00:00:00Z" } } }]);
      }
      return jsonResponse([pull({ id: 1 }), pull({ id: 2, user: { login: "bob" } })]);
    });
    const client = createGitHubClient({ clientId: "c", clientSecret: "s", fetch: fetchMock as typeof fetch });
    const items = await client.fetchActivity({
      accessToken: "t",
      account: { id: "1", name: "alice" },
      resourceId: "org/repo",
      since: new Date("2026-12-01T00:00:00Z"),
    });
    expect(items.map((i) => i.externalId)).toEqual(["commit:a1", "commit:a2", "pr:1"]);
    const firstUrl = new URL(String(fetchMock.mock.calls[0][0]));
    expect(firstUrl.searchParams.get("author")).toBe("alice");
    expect(firstUrl.searchParams.get("since")).toBe("2026-12-01T00:00:00.000Z");
    expect(fetchMock.mock.calls[0][1]?.headers).toMatchObject({ Authorization: "Bearer t" });
  });

  it("rejects a repository name that could change the API path", async () => {
    const client = createGitHubClient({ clientId: "c", clientSecret: "s", fetch: vi.fn() });
    await expect(client.fetchActivity({ accessToken: "t", account: { id: "1", name: "a" }, resourceId: "../../user", since: null })).rejects.toThrow(
      ToolRequestError,
    );
  });

  it("turns 401 into ToolAuthError (reconnect) and other failures into ToolRequestError", async () => {
    const unauthorised = createGitHubClient({ clientId: "c", clientSecret: "s", fetch: (async () => new Response("", { status: 401 })) as typeof fetch });
    await expect(unauthorised.getAccount("t")).rejects.toThrow(ToolAuthError);
    const down = createGitHubClient({ clientId: "c", clientSecret: "s", fetch: (async () => new Response("", { status: 503 })) as typeof fetch });
    await expect(down.getAccount("t")).rejects.toThrow(ToolRequestError);
  });

  it("exchanges a code for a token, and reports GitHub's refusal", async () => {
    const ok = createGitHubClient({
      clientId: "c",
      clientSecret: "s",
      fetch: (async () => jsonResponse({ access_token: "gho_x", scope: "repo,read:user" })) as typeof fetch,
    });
    await expect(ok.exchangeCode!({ code: "abc", returnUrl: "https://app/cb" })).resolves.toEqual({ accessToken: "gho_x", scopes: ["repo", "read:user"] });
    const refused = createGitHubClient({ clientId: "c", clientSecret: "s", fetch: (async () => jsonResponse({ error: "bad_verification_code" })) as typeof fetch });
    await expect(refused.exchangeCode!({ code: "abc", returnUrl: "https://app/cb" })).rejects.toThrow(/bad_verification_code/);
  });
});
