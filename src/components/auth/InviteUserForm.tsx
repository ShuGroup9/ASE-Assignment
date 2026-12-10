/**
 * @file src/components/auth/InviteUserForm.tsx
 * @description Admin "Invite a user" form on /admin/users; email, name and role.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
"use client";

import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import type { UserRole } from "@/db/auth/schema";
import FormAlert from "./FormAlert";
import { ROLE_LABELS, ROLES } from "./roles";
import { CSRF_HEADER } from "./session-requests";

/** Keep in step with INVITE_TOKEN_TTL_MS (src/lib/auth/config.ts). */
export const INVITE_LINK_HOURS = 72;

export interface InviteUserFormProps {
  /** CSRF token for the current session; sent in the x-csrf-token header. */
  csrfToken?: string;
}

type Result = { tone: "success" | "danger" | "info"; title: string; detail?: string };

export function InviteUserForm({ csrfToken }: InviteUserFormProps) {
  const id = useId();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [role, setRole] = useState<UserRole>("student");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result) alertRef.current?.focus();
  }, [result]);

  const onSubmit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (submitting) return;
    setResult(null);
    if (!email.trim() || !displayName.trim()) {
      setResult({ tone: "danger", title: "Enter an email address and a name." });
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/admin/users", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json", ...(csrfToken ? { [CSRF_HEADER]: csrfToken } : {}) },
        body: JSON.stringify({ email, displayName, role }),
      });
      const body = (await response.json().catch(() => ({}))) as {
        email?: string;
        inviteSent?: boolean;
        error?: string;
        message?: string;
      };
      if (response.ok) {
        setResult(
          body.inviteSent
            ? {
                tone: "success",
                title: `Invite sent to ${body.email}.`,
                detail: `They choose their own password with the link, which works once and expires in ${INVITE_LINK_HOURS} hours.`,
              }
            : {
                tone: "info",
                title: `Account created for ${body.email}, but the invite email could not be sent.`,
                detail: "Use \"Send reset link\" in the table below once email is working.",
              },
        );
        setEmail("");
        setDisplayName("");
        setRole("student");
        router.refresh();
      } else {
        setResult({
          tone: "danger",
          title: "Could not create the account.",
          detail: body.message ?? (body.error === "invalid_request" ? "Check the email address and name." : undefined),
        });
      }
    } catch {
      setResult({ tone: "danger", title: "Could not create the account.", detail: "Try again in a moment." });
    }
    setSubmitting(false);
  };

  return (
    <details className="card mb-4">
      <summary className="card-header fw-semibold">Invite a user</summary>
      <div className="card-body">
        {result ? (
          <div className="mb-3">
            <FormAlert ref={alertRef} tone={result.tone} title={result.title}>
              {result.detail}
            </FormAlert>
          </div>
        ) : null}
        <form className="filter-bar" onSubmit={onSubmit} noValidate aria-busy={submitting}>
          <div className="form-field filter-grow">
            <label className="form-label" htmlFor={`${id}-email`}>New user&apos;s email address</label>
            <input
              id={`${id}-email`}
              className="form-control"
              type="email"
              name="email"
              autoComplete="off"
              spellCheck={false}
              required
              maxLength={254}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="form-field filter-grow">
            <label className="form-label" htmlFor={`${id}-name`}>New user&apos;s full name</label>
            <input
              id={`${id}-name`}
              className="form-control"
              type="text"
              name="displayName"
              autoComplete="off"
              required
              maxLength={100}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
          <div className="form-field filter-select">
            <label className="form-label" htmlFor={`${id}-role`}>New user&apos;s role</label>
            <select
              id={`${id}-role`}
              className="form-control"
              name="role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
            >
              {ROLES.map((r) => (
                <option key={r} value={r}>{ROLE_LABELS[r]}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn-solid theme-primary" disabled={submitting}>
            {submitting ? "Sending..." : "Send invite"}
          </button>
        </form>
      </div>
    </details>
  );
}

export default InviteUserForm;
