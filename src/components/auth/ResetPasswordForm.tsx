/**
 * @file src/components/auth/ResetPasswordForm.tsx
 * @description New-password form for a reset link; posts the token and password to /api/auth/reset-password
 *              and explains what to do if the link is used or expired.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
"use client";

import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import FormAlert from "./FormAlert";

export const MIN_PASSWORD_LENGTH = 12;

export interface ResetPasswordFormProps {
  token: string;
  /** "welcome": the link came from an invite (new account; first password). */
  mode?: "reset" | "welcome";
}

type FieldErrors = { password?: string; confirm?: string };
type FormError = "token_invalid" | "unknown" | null;

export function ResetPasswordForm({ token, mode = "reset" }: ResetPasswordFormProps) {
  const welcome = mode === "welcome";
  const heading = welcome ? "Set your password" : "Reset password";
  const id = useId();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<FormError>(null);
  const [submitting, setSubmitting] = useState(false);
  const alertRef = useRef<HTMLDivElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (formError) alertRef.current?.focus();
  }, [formError]);

  const validate = (): FieldErrors => {
    const errors: FieldErrors = {};
    if (password.length < MIN_PASSWORD_LENGTH) {
      errors.password = `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
    }
    if (confirm !== password) {
      errors.confirm = "The passwords do not match.";
    }
    return errors;
  };

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setFormError(null);

    const errors = validate();
    setFieldErrors(errors);
    if (errors.password) return passwordRef.current?.focus();
    if (errors.confirm) return confirmRef.current?.focus();

    setSubmitting(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ token, password }),
      });

      if (response.ok) {
        router.push("/sign-in?notice=password-reset");
        return;
      }

      const body = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
      if (response.status === 410 || body.error === "token_invalid") {
        setFormError("token_invalid");
      } else if (response.status === 400 || body.error === "weak_password") {
        setFieldErrors({ password: body.message ?? "Choose a stronger password." });
        passwordRef.current?.focus();
      } else {
        setFormError("unknown");
      }
    } catch {
      setFormError("unknown");
    }
    setSubmitting(false);
  };

  if (formError === "token_invalid") {
    return (
      <div className="auth-panel">
        <h1 className="mb-4">{heading}</h1>
        <FormAlert
          ref={alertRef}
          tone="danger"
          title={welcome ? "This invite link has expired or has already been used." : "This reset link has expired or has already been used."}
        >
          {welcome ? "Ask an admin to send you a new link." : "Ask an admin to send you a new reset link."}
        </FormAlert>
        <p className="mt-4 mb-0">
          <Link href="/sign-in">Back to sign in</Link>
        </p>
      </div>
    );
  }

  const passwordHintId = `${id}-password-hint`;
  const passwordErrorId = `${id}-password-error`;
  const confirmErrorId = `${id}-confirm-error`;

  return (
    <div className="auth-panel">
      <h1 className="mb-4">{heading}</h1>
      {welcome ? <p className="mb-4">Welcome to EngageTrack 2.0. Choose a password to activate your account.</p> : null}

      {formError === "unknown" ? (
        <div className="mb-4">
          <FormAlert ref={alertRef} tone="danger" title={welcome ? "We could not set your password." : "We could not change your password."}>
            Something went wrong on our side. Try again in a moment.
          </FormAlert>
        </div>
      ) : null}

      <form id="reset-password-form" method="post" className="d-grid gap-3" onSubmit={onSubmit} noValidate aria-busy={submitting}>
        <div className="form-field">
          <label className="form-label" htmlFor={`${id}-password`}>New password</label>
          <input
            ref={passwordRef}
            id={`${id}-password`}
            className={`form-control${fieldErrors.password ? " is-invalid" : ""}`}
            type="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={MIN_PASSWORD_LENGTH}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            aria-invalid={fieldErrors.password ? true : undefined}
            aria-describedby={fieldErrors.password ? `${passwordErrorId} ${passwordHintId}` : passwordHintId}
          />
          {fieldErrors.password ? (
            <div className="invalid-feedback" id={passwordErrorId}>{fieldErrors.password}</div>
          ) : null}
          <div className="form-text" id={passwordHintId}>
            At least {MIN_PASSWORD_LENGTH} characters. A short phrase of unrelated words works well.
          </div>
        </div>

        <div className="form-field">
          <label className="form-label" htmlFor={`${id}-confirm`}>Confirm new password</label>
          <input
            ref={confirmRef}
            id={`${id}-confirm`}
            className={`form-control${fieldErrors.confirm ? " is-invalid" : ""}`}
            type="password"
            name="confirm-password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            aria-invalid={fieldErrors.confirm ? true : undefined}
            aria-describedby={fieldErrors.confirm ? confirmErrorId : undefined}
          />
          {fieldErrors.confirm ? (
            <div className="invalid-feedback" id={confirmErrorId}>{fieldErrors.confirm}</div>
          ) : null}
        </div>

        <div>
          <button type="submit" className="btn-solid theme-primary" disabled={submitting}>
            {submitting ? (
              <>
                <span className="spinner-border spinner-border-sm me-2" aria-hidden="true" />
                Saving...
              </>
            ) : (
              welcome ? "Set password" : "Set new password"
            )}
          </button>
        </div>
      </form>

      <p className="mt-4 mb-0">
        <Link href="/sign-in">Back to sign in</Link>
      </p>
    </div>
  );
}

export default ResetPasswordForm;
