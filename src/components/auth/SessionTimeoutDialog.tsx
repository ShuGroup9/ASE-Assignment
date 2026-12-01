/**
 * @file src/components/auth/SessionTimeoutDialog.tsx
 * @description Warns 2 minutes before the idle timeout; "Stay signed in" (or ESC) calls keep-alive,
 *              "Sign out now" signs out; signs out automatically at expiry.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { keepAlive, signOut } from "./session-requests";

export const IDLE_TIMEOUT_MINUTES = 30;
export const WARNING_SECONDS = 120;

// While the user is active, refresh the server session at most this often.
const KEEP_ALIVE_INTERVAL_MS = 5 * 60000;
const ACTIVITY_EVENTS = ["pointerdown", "keydown", "scroll", "touchstart"] as const;

export interface SessionTimeoutDialogProps {
  /** CSRF token for the current session; sent in the x-csrf-token header. */
  csrfToken?: string;
  idleTimeoutMinutes?: number;
  warningSeconds?: number;
}

const describeRemaining = (seconds: number) => {
  if (seconds >= 60) {
    const minutes = Math.ceil(seconds / 60);
    return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
  }
  return `${seconds} ${seconds === 1 ? "second" : "seconds"}`;
};

export function SessionTimeoutDialog({
  csrfToken,
  idleTimeoutMinutes = IDLE_TIMEOUT_MINUTES,
  warningSeconds = WARNING_SECONDS,
}: SessionTimeoutDialogProps) {
  const id = useId();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stayRef = useRef<HTMLButtonElement>(null);
  const lastActivity = useRef(0);
  const lastKeepAlive = useRef(0);
  const endingRef = useRef(false);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [busy, setBusy] = useState<"stay" | "sign-out" | null>(null);
  const [failed, setFailed] = useState(false);

  const idleMs = idleTimeoutMinutes * 60000;
  const open = secondsLeft !== null;

  const end = useCallback(
    async (notice: "signed-out" | "timed-out") => {
      if (endingRef.current) return;
      endingRef.current = true;
      setBusy("sign-out");
      if (await signOut(notice, csrfToken)) return;
      if (notice === "timed-out") {
        window.location.replace("/sign-in?notice=timed-out");
        return;
      }
      endingRef.current = false;
      setBusy(null);
      setFailed(true);
    },
    [csrfToken],
  );

  const stay = useCallback(async () => {
    if (endingRef.current) return;
    setBusy("stay");
    setFailed(false);
    const result = await keepAlive(csrfToken);
    if (result === "expired") return end("timed-out");
    setBusy(null);
    if (result === "failed") {
      setFailed(true);
      return;
    }
    lastActivity.current = lastKeepAlive.current = Date.now();
    setSecondsLeft(null);
  }, [csrfToken, end]);

  useEffect(() => {
    lastActivity.current = lastKeepAlive.current = Date.now();
  }, []);

  // Track activity while the warning is hidden.
  useEffect(() => {
    if (open) return;
    const onActivity = () => {
      const now = Date.now();
      lastActivity.current = now;
      if (now - lastKeepAlive.current >= KEEP_ALIVE_INTERVAL_MS) {
        lastKeepAlive.current = now;
        void keepAlive(csrfToken).then((result) => {
          if (result === "expired") void end("timed-out");
        });
      }
    };
    for (const type of ACTIVITY_EVENTS) window.addEventListener(type, onActivity, { passive: true });
    return () => {
      for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, onActivity);
    };
  }, [open, csrfToken, end]);

  // One clock for both the warning and the countdown.
  useEffect(() => {
    const tick = () => {
      const left = Math.ceil((lastActivity.current + idleMs - Date.now()) / 1000);
      if (left <= 0) {
        void end("timed-out");
      } else if (left <= warningSeconds) {
        setSecondsLeft(left);
      }
    };
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [idleMs, warningSeconds, end]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // Bootstrap .dialog stays visibility:hidden until its fade-in starts, and hidden elements can't take
      // focus, so retry on the next few frames.
      let frames = 0;
      const focusStay = () => {
        const button = stayRef.current;
        if (!button || !dialog.open) return;
        button.focus();
        if (document.activeElement !== button && ++frames < 30) requestAnimationFrame(focusStay);
      };
      focusStay();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const titleId = `${id}-title`;
  const bodyId = `${id}-body`;

  return (
    <dialog
      ref={dialogRef}
      className="dialog"
      aria-labelledby={titleId}
      aria-describedby={bodyId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) void stay();
      }}
    >
      <div className="dialog-header">
        <h2 className="dialog-title h5" id={titleId}>
          You will be signed out in {describeRemaining(secondsLeft ?? warningSeconds)}
        </h2>
      </div>
      <div className="dialog-body" id={bodyId}>
        <p>
          You have not done anything for a while. To keep your account safe, we will sign you out soon. Any unsaved
          work will be kept until you sign in again.
        </p>
        {failed ? (
          <p className="fs-sm fg-danger mt-2 mb-0" role="alert">
            We could not reach the server. Try again.
          </p>
        ) : null}
      </div>
      <div className="dialog-footer">
        <button
          type="button"
          className="btn-solid theme-primary"
          onClick={() => void stay()}
          disabled={busy !== null}
          ref={stayRef}
        >
          {busy === "stay" ? "Staying signed in..." : "Stay signed in"}
        </button>
        <button
          type="button"
          className="btn-outline theme-primary"
          onClick={() => void end("signed-out")}
          disabled={busy !== null}
        >
          {busy === "sign-out" ? "Signing out..." : "Sign out now"}
        </button>
      </div>
    </dialog>
  );
}

export default SessionTimeoutDialog;
