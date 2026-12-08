/**
 * @file src/lib/s3/types.ts
 * @description Types shared by the S3 tool clients, sync and activity code.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import type { ActivityType, ToolProvider } from "@/db/engagement/schema";

/** One item of activity as a tool client returns it, before it is tied to a student and team. */
export interface FetchedActivity {
  source: ToolProvider;
  type: ActivityType;
  externalId: string;
  title: string;
  url: string | null;
  occurredAt: Date;
  metadata: Record<string, string | number | boolean | null>;
}

export interface ExternalAccount {
  id: string;
  name: string;
}

export interface ExternalResource {
  id: string;
  name: string;
}

export interface TokenSet {
  accessToken: string;
  refreshToken?: string | null;
  scopes: string[];
  expiresAt?: Date | null;
}

export interface FetchActivityInput {
  accessToken: string;
  account: ExternalAccount;
  resourceId: string;
  /** Only activity at or after this time; null on the first sync. */
  since: Date | null;
}

/** What S3 needs from GitHub or Trello. */
export interface ToolClient {
  provider: ToolProvider;
  /** Where to send the student to grant access. `returnUrl` is where the tool sends them back. */
  authorizeUrl(input: { state: string; returnUrl: string }): string;
  /** GitHub only: swap the code from the callback for a token. */
  exchangeCode?(input: { code: string; returnUrl: string }): Promise<TokenSet>;
  getAccount(accessToken: string): Promise<ExternalAccount>;
  listResources(accessToken: string): Promise<ExternalResource[]>;
  fetchActivity(input: FetchActivityInput): Promise<FetchedActivity[]>;
  /** Best effort: tell the tool to forget the token. */
  revoke(accessToken: string): Promise<void>;
}

/** A tool said the token is no longer valid (revoked or expired); the student must reconnect. */
export class ToolAuthError extends Error {
  constructor(message = "The tool rejected the stored access token") {
    super(message);
    this.name = "ToolAuthError";
  }
}

/** Any other failure talking to a tool. */
export class ToolRequestError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "ToolRequestError";
  }
}
