"use client";

import { useId, useMemo, useRef, useState } from "react";
import CommentAvatar from "./CommentAvatar";
import CommentComposer from "./CommentComposer";
import CommentItem from "./CommentItem";
import { buildTree } from "./comment-tree";
import { ThreadContext } from "./thread-context";
import type { Comment, CommentChange, CommentChangeResult, CommentUser } from "./types";
import styles from "./comments.module.css";

export interface CommentThreadProps {
  initialComments: Comment[];
  viewer: CommentUser;
  authorId?: string;
  saveCommentAction: (change: CommentChange) => Promise<CommentChangeResult | null>;
}

export default function CommentThread({ initialComments, viewer, authorId, saveCommentAction }: CommentThreadProps) {
  const sortId = useId();
  const [comments, setComments] = useState(initialComments);
  const [newestFirst, setNewestFirst] = useState(false);
  const [focusId, setFocusId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const saving = useRef(false);

  const roots = useMemo(() => {
    const tree = buildTree(comments);
    return newestFirst ? tree.reverse() : tree;
  }, [comments, newestFirst]);
  const total = comments.filter((comment) => !comment.deleted).length;

  async function save(change: CommentChange) {
    if (saving.current) {
      setError("Wait for the current change to finish, then try again.");
      return false;
    }
    saving.current = true;
    setError("");
    try {
      const result = await saveCommentAction(change);
      if (result) {
        setComments(result.comments);
        setFocusId(result.addedId ?? null);
        setError("");
        return true;
      }
    } catch {
      // Keep the comment or reply draft when the server cannot save it.
    } finally {
      saving.current = false;
    }
    setError("Could not save the change. Check the comment and try again.");
    return false;
  }

  return (
    <ThreadContext value={{
      viewer,
      authorId,
      focusId,
      onAdd: (body, parentId) => save({ kind: "add", body, parentId }),
      onEdit: (id, body) => save({ kind: "edit", id, body }),
      onDelete: (id) => save({ kind: "delete", id }),
      onReact: (id, reaction) => save({ kind: "react", id, reaction }),
    }}>
      <section aria-label="Comments">
        {error && <p className="alert theme-danger" role="alert">{error}</p>}
        <div className="d-flex align-items-center justify-content-between gap-3 mb-3">
          <h2 className="h5 mb-0">{total} {total === 1 ? "comment" : "comments"}</h2>
          <div>
            <label className="visually-hidden" htmlFor={sortId}>Sort comments</label>
            <select
              id={sortId}
              className="form-control form-control-sm"
              value={newestFirst ? "newest" : "oldest"}
              onChange={(event) => setNewestFirst(event.target.value === "newest")}
            >
              <option value="oldest">Oldest first</option>
              <option value="newest">Newest first</option>
            </select>
          </div>
        </div>

        {roots.length > 0 ? (
          <ol className={styles.list}>
            {roots.map((comment) => <CommentItem key={comment.id} comment={comment} />)}
          </ol>
        ) : (
          <p className="fg-3">No comments yet. Start the discussion below.</p>
        )}

        <div className={`${styles.row} ${styles.newComment}`}>
          <CommentAvatar user={viewer} className={styles.avatar} />
          <div className={styles.main}>
            <h3 className="h6">Add a comment</h3>
            <CommentComposer
              label="Add a comment"
              submitLabel="Comment"
              placeholder="Leave a comment"
              onSubmit={(body) => save({ kind: "add", body, parentId: null })}
            />
          </div>
        </div>
      </section>
    </ThreadContext>
  );
}
