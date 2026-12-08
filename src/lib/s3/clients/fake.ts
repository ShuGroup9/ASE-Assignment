/**
 * @file src/lib/s3/clients/fake.ts
 * @description Stand-in for GitHub and Trello (S2_DEMO_MODE=true on local/ci): the connect flow and sync work with
 *              generated activity and no network, for local demos and tests.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import type { ToolProvider } from "@/db/engagement/schema";
import type { FetchedActivity, ToolClient } from "../types";

export const FAKE_CODE = "fake-code";
export const FAKE_TOKEN_PREFIX = "fake-token";

const DAY = 86400000;

/** Same input, same output: re-syncing finds the same items, so nothing is duplicated. */
function generate(provider: ToolProvider, accountId: string, resourceId: string, now: Date): FetchedActivity[] {
  const seed = [...`${accountId}${resourceId}`].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const items: FetchedActivity[] = [];
  for (let day = 0; day < 21; day++) {
    const perDay = ((seed >>> day % 13) + day) % 3;
    for (let i = 0; i < perDay; i++) {
      const at = new Date(Math.floor(now.getTime() / DAY) * DAY - day * DAY + (9 + i * 3) * 3600000);
      const id = `${resourceId}-${day}-${i}`;
      if (provider === "github") {
        const isPull = (day + i) % 5 === 0;
        items.push({
          source: "github",
          type: isPull ? "pull_request" : "commit",
          externalId: `${isPull ? "pr" : "commit"}:fake-${id}`,
          title: isPull ? `#${100 - day} Demo feature ${day}` : `feat: demo change ${day}.${i}`,
          url: null,
          occurredAt: at,
          metadata: isPull ? { number: 100 - day, state: day > 3 ? "merged" : "open" } : { sha: `fake${day}${i}` },
        });
      } else {
        const type = (["card_created", "card_moved", "card_comment"] as const)[(day + i) % 3];
        items.push({
          source: "trello",
          type,
          externalId: `action:fake-${id}`,
          title: `Demo card ${day}.${i}`,
          url: null,
          occurredAt: at,
          metadata: type === "card_moved" ? { from: "To do", to: "Doing" } : {},
        });
      }
    }
  }
  return items;
}

export function createFakeClient(provider: ToolProvider, now: () => Date = () => new Date()): ToolClient {
  return {
    provider,
    authorizeUrl({ state, returnUrl }) {
      const back = new URL(returnUrl);
      if (provider === "github") {
        back.search = new URLSearchParams({ code: FAKE_CODE, state }).toString();
      } else {
        back.searchParams.set("state", state);
        back.hash = `token=${FAKE_TOKEN_PREFIX}-trello`;
      }
      return back.toString();
    },
    async exchangeCode({ code }) {
      if (code !== FAKE_CODE) throw new Error("Unknown fake code");
      return { accessToken: `${FAKE_TOKEN_PREFIX}-github`, scopes: ["fake"] };
    },
    async getAccount() {
      return { id: `fake-${provider}-account`, name: provider === "github" ? "demo-student" : "demostudent" };
    },
    async listResources() {
      return provider === "github"
        ? [{ id: "demo-org/group-project", name: "demo-org/group-project" }]
        : [{ id: "fakeboard01", name: "Group project board" }];
    },
    async fetchActivity({ account, resourceId, since }) {
      return generate(provider, account.id, resourceId, now()).filter((a) => !since || a.occurredAt >= since);
    },
    async revoke() {},
  };
}
