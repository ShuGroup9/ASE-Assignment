/**
 * @file src/lib/s3/providers.ts
 * @description What each tool collects and why; shown on the consent screen before connecting.
 *              Shared by server and browser code, so no server-only imports here.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import type { ActivityType, ToolProvider } from "@/db/engagement/schema";

/**
 * Bump when the wording below changes in a way students must agree to again.
 * Students who agreed to an older version are asked again before they can reconnect.
 */
export const NOTICE_VERSION = 1;

export interface ToolNotice {
  provider: ToolProvider;
  name: string;
  /** Linked thing, e.g. "repository" or "board". */
  resourceNoun: string;
  collects: string[];
  notCollected: string[];
  why: string;
  access: string;
  retention: string;
}

export const TOOL_NOTICES: Record<ToolProvider, ToolNotice> = {
  github: {
    provider: "github",
    name: "GitHub",
    resourceNoun: "repository",
    collects: [
      "Your GitHub username and account id, to match your activity to you",
      "Commits you authored in your team's repository: message, date, link and commit id",
      "Pull requests you opened in that repository: title, number, state, dates and link",
    ],
    notCollected: [
      "The contents of your code or files",
      "Any other repository, or other people's activity",
      "Your email address, followers or private profile details",
    ],
    why: "To show you and your supervisor a record of your contribution to the group project, and to warn early if activity drops.",
    access:
      "GitHub asks for read access to repositories (the \"repo\" scope) so private team repositories can be read. EngageTrack never writes to GitHub.",
    retention:
      "Kept while you are connected and for the rest of the module. Disconnecting stops collection straight away, and you can delete what was collected.",
  },
  trello: {
    provider: "trello",
    name: "Trello",
    resourceNoun: "board",
    collects: [
      "Your Trello username and member id, to match your activity to you",
      "Cards you created on your team's board: card name, date and link",
      "Cards you moved between lists, and comments you added: card name, lists, date and link",
    ],
    notCollected: [
      "Comment text, card descriptions or attachments",
      "Any other board, or other people's activity",
      "Your email address or account settings",
    ],
    why: "To show you and your supervisor a record of how you contributed to planning and task tracking for the group project.",
    access: "Trello is asked for read-only access. EngageTrack never changes your boards or cards.",
    retention:
      "Kept while you are connected and for the rest of the module. Disconnecting stops collection straight away, and you can delete what was collected.",
  },
};

export const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  commit: "Commit",
  pull_request: "Pull request",
  card_created: "Card created",
  card_moved: "Card moved",
  card_comment: "Card comment",
};

export const SOURCE_LABELS: Record<ToolProvider, string> = { github: "GitHub", trello: "Trello" };

export const isToolProvider = (value: unknown): value is ToolProvider => value === "github" || value === "trello";
