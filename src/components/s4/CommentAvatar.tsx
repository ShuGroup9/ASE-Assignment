import type { CommentUser } from "./types";
import styles from "./comments.module.css";

const THEMES = ["primary", "accent", "success", "info", "warning", "danger"];

/** Initials on a colour that stays the same for a given user. Decorative: the name is always beside it. */
export default function CommentAvatar({ user, className = "" }: { user: CommentUser; className?: string }) {
  const hash = [...user.id].reduce((sum, char) => sum + char.charCodeAt(0), 0);
  const initials = user.displayName.split(/\s+/).map((word) => word[0]).slice(0, 2).join("");
  return (
    <span className={`avatar avatar-subtle theme-${THEMES[hash % THEMES.length]} ${styles.initials} ${className}`} aria-hidden="true">
      {initials}
    </span>
  );
}
