/**
 * @file src/lib/s3/clients/index.ts
 * @description Picks the real or fake client for a tool, from the environment.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import "server-only";
import type { ToolProvider } from "@/db/engagement/schema";
import { getEnv } from "@/lib/env";
import type { ToolClient } from "../types";
import { createFakeClient } from "./fake";
import { createGitHubClient } from "./github";
import { createTrelloClient } from "./trello";

let override: ((provider: ToolProvider) => ToolClient) | undefined;

/** Tests only: replace the clients. Pass undefined to restore. */
export function setToolClientFactory(factory?: (provider: ToolProvider) => ToolClient) {
  override = factory;
}

export function getToolClient(provider: ToolProvider): ToolClient {
  if (override) return override(provider);
  const env = getEnv();
  if (env.S3_FAKE_TOOLS) return createFakeClient(provider);
  return provider === "github"
    ? createGitHubClient({ clientId: env.GITHUB_CLIENT_ID, clientSecret: env.GITHUB_CLIENT_SECRET })
    : createTrelloClient({ apiKey: env.TRELLO_API_KEY });
}

/** Is this tool ready to connect in this environment? */
export function isToolConfigured(provider: ToolProvider): boolean {
  const env = getEnv();
  if (env.S3_FAKE_TOOLS) return true;
  return provider === "github" ? !!(env.GITHUB_CLIENT_ID && env.GITHUB_CLIENT_SECRET) : !!env.TRELLO_API_KEY;
}
