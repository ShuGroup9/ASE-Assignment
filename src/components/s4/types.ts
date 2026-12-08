import type { UserRole } from "@/db/auth/schema";

export interface CommentUser {
  id: string;
  displayName: string;
  role: UserRole;
}

export const REACTIONS = ["👍", "👎", "😄", "🎉", "😕", "❤️", "🚀", "👀"] as const;
export type Reaction = (typeof REACTIONS)[number];
export const MAX_COMMENT_LENGTH = 1023;

/** Stored flat, one row per comment; `parentId` is what makes it a tree. */
export interface Comment {
  id: string;
  /** null for a top-level comment. */
  parentId: string | null;
  author: CommentUser;
  /** Markdown source. */
  body: string;
  /** ISO timestamps. */
  createdAt: string;
  editedAt?: string;
  /** Set when a comment with replies is deleted: the replies stay under a placeholder. */
  deleted?: boolean;
  /** User ids per reaction. */
  reactions: Partial<Record<Reaction, string[]>>;
}

export interface CommentNode extends Comment {
  replies: CommentNode[];
}

export type CommentChange =
  | { kind: "add"; body: string; parentId: string | null }
  | { kind: "edit"; id: string; body: string }
  | { kind: "delete"; id: string }
  | { kind: "react"; id: string; reaction: Reaction };

export interface CommentChangeResult {
  comments: Comment[];
  addedId?: string;
}
