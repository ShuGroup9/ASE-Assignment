import { useEffect, useId, useRef, useState } from "react";
import CommentAvatar from "./CommentAvatar";
import CommentComposer from "./CommentComposer";
import Markdown from "./Markdown";
import { countReplies } from "./comment-tree";
import { useThread } from "./thread-context";
import { REACTIONS, type CommentNode, type CommentUser } from "./types";
import styles from "./comments.module.css";

/** Replies deeper than this stop indenting, so long exchanges stay readable. */
const MAX_INDENT = 5;

const ROLE_LABELS = { student: "Student", supervisor: "Supervisor", admin: "Admin" };

const UNITS = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]] as const;
const relative = new Intl.RelativeTimeFormat("en-GB", { numeric: "auto" });
const absolute = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" });

function timeAgo(iso: string): string {
  const seconds = (Date.now() - Date.parse(iso)) / 1000;
  const unit = UNITS.find(([, size]) => seconds >= size);
  return unit ? relative.format(-Math.floor(seconds / unit[1]), unit[0]) : "just now";
}

export interface CommentItemProps {
  comment: CommentNode;
  depth?: number;
  parentAuthor?: CommentUser;
}

export default function CommentItem({ comment, depth = 0, parentAuthor }: CommentItemProps) {
  const { viewer, authorId, focusId, onAdd, onEdit, onDelete, onReact } = useThread();
  const repliesId = useId();
  const [isReplying, setIsReplying] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isOpen, setIsOpen] = useState(true);
  const articleRef = useRef<HTMLElement>(null);
  const replyRef = useRef<HTMLButtonElement>(null);

  const { id, author, deleted } = comment;
  const isOwn = author.id === viewer.id;
  const replyCount = countReplies(comment);
  const hasReplies = comment.replies.length > 0;
  const given = REACTIONS.filter((reaction) => comment.reactions[reaction]?.length);

  // Takes keyboard and screen reader users to the comment they just posted.
  useEffect(() => {
    if (focusId !== id) return;
    articleRef.current?.focus({ preventScroll: true });
    articleRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [focusId, id]);

  const closeReply = () => {
    setIsReplying(false);
    replyRef.current?.focus();
  };

  return (
    <li className={styles.item}>
      <div className={`${styles.row} ${hasReplies && isOpen && depth < MAX_INDENT ? styles.rowWithReplies : ""}`}>
        <CommentAvatar user={author} className={`${styles.avatar} ${deleted ? styles.avatarDeleted : ""}`} />

        <div className={styles.main}>
          {deleted ? (
            <article className={`card ${styles.deleted}`} id={`comment-${id}`}>This comment was deleted.</article>
          ) : isEditing ? (
            <CommentComposer
              label="Edit comment"
              submitLabel="Update comment"
              initialValue={comment.body}
              autoFocus
              onCancel={() => setIsEditing(false)}
              onSubmit={async (body) => {
                const saved = body === comment.body || await onEdit(id, body);
                if (saved) setIsEditing(false);
                return saved;
              }}
            />
          ) : (
            <article
              ref={articleRef}
              id={`comment-${id}`}
              className={`card ${styles.comment} ${isOwn ? styles.own : ""}`}
              tabIndex={-1}
              aria-label={`Comment by ${author.displayName}`}
            >
              <header className={`card-header ${styles.header}`}>
                <CommentAvatar user={author} className={styles.headerAvatar} />
                <div className={styles.headerText}>
                  <div className={styles.byline}>
                    <strong>{author.displayName}</strong>{" "}
                    <span className="fg-2">
                      {parentAuthor ? <>replied to <span className="fw-medium">{parentAuthor.displayName}</span></> : "commented"}{" "}
                      <a className="fg-2" href={`#comment-${id}`}>
                        <time dateTime={comment.createdAt} title={absolute.format(new Date(comment.createdAt))}>
                          {timeAgo(comment.createdAt)}
                        </time>
                      </a>
                      {comment.editedAt ? (
                        <span title={absolute.format(new Date(comment.editedAt))}> · edited</span>
                      ) : null}
                    </span>
                  </div>
                  {author.id === authorId ? <span className="badge badge-outline theme-secondary">Author</span> : null}
                  <span className="badge badge-outline theme-secondary">{ROLE_LABELS[author.role]}</span>
                </div>
                {isOwn ? (
                  <div>
                    <button
                      type="button"
                      className="btn-text btn-icon btn-xs theme-secondary"
                      data-bs-toggle="menu"
                      data-bs-placement="bottom-end"
                      aria-expanded="false"
                      aria-label="Comment actions"
                    >
                      <span aria-hidden="true">•••</span>
                    </button>
                    <div className="menu">
                      <button type="button" className="menu-item" onClick={() => setIsEditing(true)}>Edit</button>
                      <button
                        type="button"
                        className="menu-item theme-danger"
                        onClick={() => {
                          if (window.confirm("Are you sure you want to delete this comment?")) void onDelete(id);
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ) : null}
              </header>

              <div className={styles.body}>
                <Markdown source={comment.body} />
              </div>

              <footer className={styles.actions}>
                <div>
                  <button
                    type="button"
                    className={`btn-outline btn-xs theme-secondary ${styles.pill}`}
                    data-bs-toggle="menu"
                    aria-expanded="false"
                    aria-label="Add reaction"
                  >
                    <span aria-hidden="true">☺ +</span>
                  </button>
                  <div className={`menu ${styles.reactionMenu}`}>
                    {REACTIONS.map((reaction) => (
                      <button
                        key={reaction}
                        type="button"
                        className="menu-item"
                        aria-label={`React with ${reaction}`}
                        onClick={() => void onReact(id, reaction)}
                      >
                        {reaction}
                      </button>
                    ))}
                  </div>
                </div>
                {given.map((reaction) => {
                  const users = comment.reactions[reaction] ?? [];
                  const mine = users.includes(viewer.id);
                  return (
                    <button
                      key={reaction}
                      type="button"
                      className={`${mine ? `btn-subtle theme-primary ${styles.mine}` : "btn-outline theme-secondary"} btn-xs ${styles.pill}`}
                      aria-pressed={mine}
                      aria-label={`${reaction} ${users.length}`}
                      onClick={() => void onReact(id, reaction)}
                    >
                      {reaction} {users.length}
                    </button>
                  );
                })}
                <button
                  ref={replyRef}
                  type="button"
                  className="btn-text btn-xs theme-secondary ms-auto"
                  aria-expanded={isReplying}
                  onClick={() => setIsReplying(!isReplying)}
                >
                  Reply<span className="visually-hidden"> to {author.displayName}</span>
                </button>
              </footer>
            </article>
          )}

          {isReplying && !deleted ? (
            <div className="mt-2">
              <CommentComposer
                label={`Reply to ${author.displayName}`}
                submitLabel="Reply"
                placeholder={`Reply to ${author.displayName}…`}
                autoFocus
                onCancel={closeReply}
                onSubmit={async (body) => {
                  const saved = await onAdd(body, id);
                  if (saved) {
                    setIsOpen(true);
                    setIsReplying(false);
                  }
                  return saved;
                }}
              />
            </div>
          ) : null}

          {hasReplies ? (
            <button
              type="button"
              className={`btn-text btn-xs theme-primary ${styles.toggle}`}
              aria-expanded={isOpen}
              aria-controls={repliesId}
              onClick={() => setIsOpen(!isOpen)}
            >
              <span className="text-md" aria-hidden="true">{isOpen ? "▾" : "▸"}</span>
              {replyCount} {replyCount === 1 ? "reply" : "replies"}
            </button>
          ) : null}
        </div>
      </div>

      {hasReplies ? (
        // Hidden rather than unmounted, so collapsing a thread keeps half-written replies inside it.
        <ol id={repliesId} hidden={!isOpen} className={`${styles.replies} ${depth < MAX_INDENT ? styles.indented : ""}`}>
          {comment.replies.map((reply) => (
            <CommentItem key={reply.id} comment={reply} depth={depth + 1} parentAuthor={author} />
          ))}
        </ol>
      ) : null}
    </li>
  );
}
