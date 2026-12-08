import { useId, useRef, useState, type KeyboardEvent, type SubmitEvent } from "react";
import Markdown from "./Markdown";
import { MAX_COMMENT_LENGTH } from "./types";
import styles from "./comments.module.css";

const FORMATS = [
  { label: "Bold", text: <strong>B</strong>, before: "**", after: "**" },
  { label: "Italic", text: <em>I</em>, before: "*", after: "*" },
  { label: "Code", text: <code>{"<>"}</code>, before: "`", after: "`" },
  { label: "Link", text: <u>Link</u>, before: "[", after: "](https://)" },
];

export interface CommentComposerProps {
  /** Accessible name of the text box. */
  label: string;
  submitLabel: string;
  initialValue?: string;
  placeholder?: string;
  autoFocus?: boolean;
  onSubmit: (body: string) => Promise<boolean>;
  onCancel?: () => void;
}

export default function CommentComposer(props: CommentComposerProps) {
  const { label, submitLabel, initialValue = "", placeholder, autoFocus, onSubmit, onCancel } = props;
  const id = useId();
  const [body, setBody] = useState(initialValue);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const isEmpty = body.trim() === "";

  const submit = async () => {
    if (isEmpty || saving) return;
    setSaving(true);
    try {
      if (await onSubmit(body.trim())) {
        setBody("");
        setPreview(false);
      }
    } finally {
      setSaving(false);
    }
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      void submit();
    }
  };

  const format = (before: string, after: string) => {
    const box = textRef.current;
    if (!box) return;
    if (body.length + before.length + after.length > MAX_COMMENT_LENGTH) return;
    const { selectionStart: start, selectionEnd: end } = box;
    box.focus();
    box.setRangeText(before + body.slice(start, end) + after, start, end);
    box.setSelectionRange(start + before.length, end + before.length);
    setBody(box.value);
  };

  return (
    <form
      className={`card ${styles.composer}`}
      aria-busy={saving}
      onSubmit={(event: SubmitEvent<HTMLFormElement>) => {
        event.preventDefault();
        void submit();
      }}
    >
      <div className={`card-header ${styles.composerHeader}`}>
        <div className="nav nav-tabs" role="group" aria-label="Editor mode">
          {["Write", "Preview"].map((mode) => {
            const active = preview === (mode === "Preview");
            return (
              <button
                key={mode}
                type="button"
                className={`nav-link${active ? " active" : ""}`}
                aria-pressed={active}
                onClick={() => setPreview(mode === "Preview")}
              >
                {mode}
              </button>
            );
          })}
        </div>
        {preview ? null : (
          <div className={styles.toolbar} role="group" aria-label="Formatting">
            {FORMATS.map(({ label: name, text, before, after }) => (
              <button
                key={name}
                type="button"
                className="btn-text btn-sm theme-secondary"
                aria-label={name}
                title={name}
                disabled={saving}
                onClick={() => format(before, after)}
              >
                {text}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={styles.composerBody}>
        {preview ? (
          <div className={styles.preview}>
            {isEmpty ? <p className="fg-3 mb-0">Nothing to preview</p> : <Markdown source={body} />}
          </div>
        ) : (
          <>
            <label className="visually-hidden" htmlFor={id}>{label}</label>
            <textarea
              ref={textRef}
              id={id}
              className={`form-control ${styles.textarea}`}
              rows={4}
              maxLength={MAX_COMMENT_LENGTH}
              readOnly={saving}
              value={body}
              placeholder={placeholder}
              autoFocus={autoFocus}
              onChange={(event) => setBody(event.target.value)}
              onKeyDown={onKeyDown}
            />
          </>
        )}
        <div className={styles.composerFooter}>
          <span className="fg-3 text-xs">Markdown supported. Ctrl/⌘ + Enter to send.</span>
          <div className="d-flex gap-2 ms-auto">
            {onCancel ? (
              <button type="button" className="btn-outline btn-sm theme-secondary" onClick={onCancel} disabled={saving}>Cancel</button>
            ) : null}
            <button type="submit" className={`btn-solid btn-sm theme-success ${styles.submit}`} disabled={isEmpty || saving}>
              {saving ? "Saving…" : submitLabel}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
