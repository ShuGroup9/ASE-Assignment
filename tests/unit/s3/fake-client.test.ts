/**
 * @file tests/unit/s3/fake-client.test.ts
 * @description The fake tool client used for local demos and tests is deterministic and respects `since`.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */
import { describe, expect, it } from "vitest";
import { createFakeClient, FAKE_CODE } from "@/lib/s3/clients/fake";

const now = () => new Date("2026-12-07T12:00:00Z");

describe("fake tool client", () => {
  it("returns the same activity on every sync, so nothing is duplicated", async () => {
    const client = createFakeClient("github", now);
    const input = { accessToken: "t", account: { id: "acc", name: "demo" }, resourceId: "o/r", since: null };
    const first = await client.fetchActivity(input);
    expect(first.length).toBeGreaterThan(0);
    expect(await client.fetchActivity(input)).toEqual(first);
    expect(new Set(first.map((i) => i.externalId)).size).toBe(first.length);
  });

  it("filters by since", async () => {
    const client = createFakeClient("trello", now);
    const since = new Date("2026-12-05T00:00:00Z");
    const items = await client.fetchActivity({ accessToken: "t", account: { id: "acc", name: "demo" }, resourceId: "b", since });
    expect(items.every((i) => i.occurredAt >= since && i.source === "trello")).toBe(true);
  });

  it("completes the connect round trip without the network", async () => {
    const github = createFakeClient("github");
    const back = new URL(github.authorizeUrl({ state: "s", returnUrl: "https://app/api/connections/github/callback" }));
    expect(back.searchParams.get("code")).toBe(FAKE_CODE);
    await expect(github.exchangeCode!({ code: FAKE_CODE, returnUrl: "" })).resolves.toMatchObject({ accessToken: expect.any(String) });
    const trello = new URL(createFakeClient("trello").authorizeUrl({ state: "s", returnUrl: "https://app/connections/trello/callback" }));
    expect(trello.hash).toMatch(/^#token=/);
    expect(trello.searchParams.get("state")).toBe("s");
  });
});
