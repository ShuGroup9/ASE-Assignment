/**
 * @file src/components/auth/SignInForm.tsx
 * @description Sign-in form; email and password fields, posts to /api/auth/sign-in,
 *              shows the invalid-credentials and lockout alerts.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
"use client";

import { useEffect, useId, useRef, useState, type SubmitEvent, type Ref } from "react";
import FormAlert from "./FormAlert";

export const LOCKOUT_MINUTES = 15;

export type SignInNotice = "signed-out" | "timed-out" | "password-reset";

export interface SignInFormProps {
  /** Info banner shown above the form, e.g. after signing out. */
  notice?: SignInNotice;
}

type SignInError =
  | { kind: "invalid"; attemptsRemaining?: number }
  | { kind: "locked"; lockedUntil: Date | null }
  | { kind: "unknown" };

const NOTICES: Record<SignInNotice, { title: string; detail: string }> = {
  "signed-out": { title: "You have signed out.", detail: "Sign in again to continue." },
  "timed-out": { title: "You were signed out because you were inactive.", detail: "Sign in again to continue." },
  "password-reset": { title: "Your password has been changed.", detail: "Sign in with your new password." },
};

const formatTime = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(date);

async function parseError(response: Response): Promise<SignInError> {
  const body = (await response.json().catch(() => ({}))) as {
    error?: string;
    attemptsRemaining?: number;
    lockedUntil?: string;
  };
  if (response.status === 423 || body.error === "locked") {
    const until = body.lockedUntil ? new Date(body.lockedUntil) : null;
    return { kind: "locked", lockedUntil: until && !Number.isNaN(until.getTime()) ? until : null };
  }
  if (response.status === 401 || body.error === "invalid_credentials") {
    return { kind: "invalid", attemptsRemaining: body.attemptsRemaining };
  }
  return { kind: "unknown" };
}

export function SignInForm({ notice }: SignInFormProps) {
  const id = useId();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<SignInError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (error) alertRef.current?.focus();
  }, [error]);

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/sign-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email: email.trim(), password }),
      });

      if (response.ok) {
        const body = (await response.json().catch(() => ({}))) as { redirectTo?: string };
        // Only follow same-origin relative paths.
        const target = body.redirectTo?.startsWith("/") && !body.redirectTo.startsWith("//") ? body.redirectTo : "/dashboard";
        window.location.assign(target);
        return;
      }

      setError(await parseError(response));
      setPassword("");
    } catch {
      setError({ kind: "unknown" });
    }
    setSubmitting(false);
  };

  const invalid = error?.kind === "invalid" || error?.kind === "locked";
  const errorId = `${id}-error`;

  return (
    <div className="auth-panel">
      <h1 className="mb-4">Sign in</h1>

      {notice && !error ? (
        <div className="mb-4">
          <FormAlert tone={notice === "password-reset" ? "success" : "info"} title={NOTICES[notice].title}>
            {NOTICES[notice].detail}
          </FormAlert>
        </div>
      ) : null}

      {error ? (
        <div className="mb-4" id={errorId}>
          <SignInErrorAlert ref={alertRef} error={error} />
        </div>
      ) : null}

      <form method="post" data-csrf="json-fetch" className="d-grid gap-3" onSubmit={onSubmit} aria-busy={submitting}>
        <div className="form-field">
          <label className="form-label" htmlFor={`${id}-email`}>Email address</label>
          <input
            id={`${id}-email`}
            className={`form-control${invalid ? " is-invalid" : ""}`}
            type="email"
            name="email"
            autoComplete="username"
            inputMode="email"
            spellCheck={false}
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            aria-invalid={invalid || undefined}
            aria-describedby={error ? errorId : undefined}
          />
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor={`${id}-password`}>Password</label>
          <input
            id={`${id}-password`}
            className={`form-control${invalid ? " is-invalid" : ""}`}
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={invalid || undefined}
            aria-describedby={error ? errorId : undefined}
          />
        </div>

        <div>
          <button type="submit" className="btn-solid theme-primary" disabled={submitting}>
            {submitting ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                Signing in...
              </>
            ) : (
              "Sign in"
            )}
          </button>
        </div>
      </form>

      <p className="mt-4 mb-0 fg-2">Forgotten your password? Ask an admin for a reset link.</p>
    </div>
  );
}

export default SignInForm;

function SignInErrorAlert({ error, ref }: { error: SignInError; ref: Ref<HTMLDivElement> }) {
  switch (error.kind) {
    case "invalid": {
      const left = error.attemptsRemaining;
      return (
        <FormAlert ref={ref} tone="danger" title="Email or password is incorrect.">
          Check them and try again.
          {typeof left === "number" && left > 0
            ? ` ${left} ${left === 1 ? "attempt" : "attempts"} left before a ${LOCKOUT_MINUTES}-minute lock.`
            : null}
        </FormAlert>
      );
    }
    case "locked":
      return (
        <FormAlert
          ref={ref}
          tone="danger"
          title={error.lockedUntil ? `Account locked until ${formatTime(error.lockedUntil)}.` : "Account locked."}
        >
          {error.lockedUntil
            ? "Too many attempts. You can try again after this time."
            : `Too many attempts. You can try again in ${LOCKOUT_MINUTES} minutes.`}
        </FormAlert>
      );
    default:
      return (
        <FormAlert ref={ref} tone="danger" title="We could not sign you in.">
          Something went wrong on our side. Try again in a moment.
        </FormAlert>
      );
  }
}
