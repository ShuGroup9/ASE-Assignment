import { createContext, useContext } from "react";
import type { CommentUser, Reaction } from "./types";

export interface ThreadContextValue {
  viewer: CommentUser;
  /** Who opened the discussion; their comments get an "Author" badge. */
  authorId?: string;
  focusId: string | null;
  onAdd: (body: string, parentId: string | null) => Promise<boolean>;
  onEdit: (id: string, body: string) => Promise<boolean>;
  onDelete: (id: string) => Promise<boolean>;
  onReact: (id: string, reaction: Reaction) => Promise<boolean>;
}

export const ThreadContext = createContext<ThreadContextValue | null>(null);

export function useThread(): ThreadContextValue {
  const value = useContext(ThreadContext);
  if (!value) throw new Error("CommentItem must be rendered inside CommentThread");
  return value;
}
