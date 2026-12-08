/**
 * @file src/lib/s3/clients/trello.ts
 * @description Trello client: read-only authorisation, member and board lookup, and the student's card
 *              activity on the team board, mapped to the common activity format.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 * @see https://developer.atlassian.com/cloud/trello/guides/rest-api/authorization/
 */

import type { FetchedActivity, ToolClient } from "../types";
import { ToolRequestError } from "../types";
import { type Fetch, request, requestJson } from "./http";

const API = "https://api.trello.com/1";
export const TRELLO_SCOPES = ["read"];
const ACTION_FILTER = "createCard,updateCard:idList,commentCard";

export interface TrelloAction {
  id: string;
  type: string;
  date: string;
  data: {
    board?: { id: string };
    card?: { id: string; name: string; shortLink?: string };
    listBefore?: { name: string };
    listAfter?: { name: string };
    list?: { name: string };
  };
}

/** null for actions S3 doesn't record. */
export function mapTrelloAction(a: TrelloAction): FetchedActivity | null {
  const card = a.data.card;
  if (!card) return null;
  const base = {
    source: "trello" as const,
    externalId: `action:${a.id}`,
    url: card.shortLink ? `https://trello.com/c/${card.shortLink}` : null,
    occurredAt: new Date(a.date),
  };
  const name = card.name.slice(0, 280);
  switch (a.type) {
    case "createCard":
      return { ...base, type: "card_created", title: name, metadata: { list: a.data.list?.name ?? null } };
    case "updateCard":
      if (!a.data.listAfter) return null;
      return {
        ...base,
        type: "card_moved",
        title: name,
        metadata: { from: a.data.listBefore?.name ?? null, to: a.data.listAfter.name },
      };
    case "commentCard":
      // The comment text is deliberately not stored (see the Trello consent notice).
      return { ...base, type: "card_comment", title: name, metadata: {} };
    default:
      return null;
  }
}

export function createTrelloClient(options: { apiKey?: string; fetch?: Fetch }): ToolClient {
  const fetchImpl = options.fetch ?? fetch;
  const key = () => {
    if (!options.apiKey) throw new ToolRequestError("Trello is not configured (set TRELLO_API_KEY)");
    return options.apiKey;
  };
  const url = (path: string, token: string, params: Record<string, string> = {}) => {
    const u = new URL(`${API}${path}`);
    u.search = new URLSearchParams({ ...params, key: key(), token }).toString();
    return u.toString();
  };

  return {
    provider: "trello",

    authorizeUrl({ state, returnUrl }) {
      const back = new URL(returnUrl);
      back.searchParams.set("state", state);
      const u = new URL("https://trello.com/1/authorize");
      u.search = new URLSearchParams({
        expiration: "never",
        name: "EngageTrack",
        scope: TRELLO_SCOPES.join(","),
        response_type: "token",
        callback_method: "fragment",
        key: key(),
        return_url: back.toString(),
      }).toString();
      return u.toString();
    },

    async getAccount(token) {
      const me = await requestJson<{ id: string; username: string }>(
        fetchImpl,
        url("/members/me", token, { fields: "username" }),
      );
      return { id: me.id, name: me.username };
    },

    async listResources(token) {
      const boards = await requestJson<{ id: string; name: string }[]>(
        fetchImpl,
        url("/members/me/boards", token, { filter: "open", fields: "name" }),
      );
      return boards.map((b) => ({ id: b.id, name: b.name }));
    },

    async fetchActivity({ accessToken, account, resourceId, since }) {
      const params: Record<string, string> = { filter: ACTION_FILTER, limit: "1000" };
      if (since) params.since = since.toISOString();
      const actions = await requestJson<TrelloAction[]>(
        fetchImpl,
        url(`/members/${encodeURIComponent(account.id)}/actions`, accessToken, params),
      );
      return actions
        .filter((a) => a.data.board?.id === resourceId)
        .map(mapTrelloAction)
        .filter((a): a is FetchedActivity => a !== null);
    },

    async revoke(token) {
      await request(fetchImpl, url(`/tokens/${encodeURIComponent(token)}`, token), { method: "DELETE" });
    },
  };
}
