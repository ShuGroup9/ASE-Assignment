/**
 * @file tests/unit/s3/trello-client.test.ts
 * @description Trello client; authorize URL, mapping card actions to the common format, board filtering.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */
import { describe, expect, it, vi } from "vitest";
import { createTrelloClient, mapTrelloAction, type TrelloAction } from "@/lib/s3/clients/trello";

const action = (over: Partial<TrelloAction>): TrelloAction => ({
  id: "a1",
  type: "createCard",
  date: "2026-12-03T12:00:00Z",
  data: { board: { id: "b1" }, card: { id: "c1", name: "Login page", shortLink: "AbC123" }, list: { name: "To do" } },
  ...over,
});

describe("Trello mapping", () => {
  it("maps created, moved and commented cards, labelled trello", () => {
    expect(mapTrelloAction(action({}))).toMatchObject({
      source: "trello",
      type: "card_created",
      externalId: "action:a1",
      title: "Login page",
      url: "https://trello.com/c/AbC123",
      metadata: { list: "To do" },
    });
    expect(
      mapTrelloAction(action({ type: "updateCard", data: { card: { id: "c1", name: "Login page" }, listBefore: { name: "To do" }, listAfter: { name: "Done" } } })),
    ).toMatchObject({ type: "card_moved", metadata: { from: "To do", to: "Done" }, url: null });
    expect(mapTrelloAction(action({ type: "commentCard" }))).toMatchObject({ type: "card_comment", metadata: {} });
  });

  it("ignores updates that aren't moves, other action types, and actions without a card", () => {
    expect(mapTrelloAction(action({ type: "updateCard" }))).toBeNull();
    expect(mapTrelloAction(action({ type: "addMemberToBoard" }))).toBeNull();
    expect(mapTrelloAction(action({ data: {} }))).toBeNull();
  });
});

describe("Trello client", () => {
  it("asks for read-only access and passes the state back through the return URL", () => {
    const client = createTrelloClient({ apiKey: "key1", fetch: vi.fn() });
    const url = new URL(client.authorizeUrl({ state: "s1", returnUrl: "https://app/connections/trello/callback" }));
    expect(url.searchParams.get("scope")).toBe("read");
    expect(url.searchParams.get("key")).toBe("key1");
    expect(new URL(url.searchParams.get("return_url")!).searchParams.get("state")).toBe("s1");
  });

  it("keeps only actions on the linked board", async () => {
    const fetchMock = vi.fn(async () =>
      new Response(JSON.stringify([action({ id: "a1" }), action({ id: "a2", data: { board: { id: "other" }, card: { id: "c", name: "x" } } })]), { status: 200 }),
    );
    const client = createTrelloClient({ apiKey: "k", fetch: fetchMock as typeof fetch });
    const items = await client.fetchActivity({ accessToken: "t", account: { id: "m1", name: "alice" }, resourceId: "b1", since: null });
    expect(items.map((i) => i.externalId)).toEqual(["action:a1"]);
    const url = new URL(String((fetchMock.mock.calls[0] as unknown[])[0]));
    expect(url.pathname).toBe("/1/members/m1/actions");
    expect(url.searchParams.get("since")).toBeNull();
  });
});
