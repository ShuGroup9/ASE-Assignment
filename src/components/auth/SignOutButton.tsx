/**
 * @file src/components/auth/SignOutButton.tsx
 * @description Posts to /api/auth/sign-out with the CSRF token,
 *              then does a full page navigation to /sign-in so no cached protected page survives.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
"use client";

import { useState } from "react";
import { FormAlert } from "./FormAlert";

export const CSRF_HEADER = "x-csrf-token";

export interface SignOutButtonProps {
  /** CSRF token for the current session; sent in the x-csrf-token header. */
  csrfToken?: string;
  className?: string;
}

export function SignOutButton({ csrfToken, className = "btn-outline theme-secondary btn-sm" }: SignOutButtonProps) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const signOut = async () => {
    if (pending) return;

    setPending(true);
    setFailed(false);

    try {
      const response = await fetch("/api/auth/sign-out", {
        method: "POST",
        credentials: "same-origin",
        headers: csrfToken ? { [CSRF_HEADER]: csrfToken } : undefined,
      });
      if (response.ok || response.status === 401) {
        // Full navigation (not router.push) so the client router cache of protected pages is dropped.
        window.location.replace("/sign-in?notice=signed-out");
        return;
      }
      setFailed(true);
    } catch {
      setFailed(true);
    }
    setPending(false);
  };

  return (
    <>
      <button type="button" className={className} onClick={signOut} disabled={pending} aria-busy={pending}>
        {pending ? "Signing out..." : "Sign out"}
      </button>
      <div className="position-fixed top-0 end-0 p-3" style={{ zIndex: 1080 }}>
        {failed && (
          <div>
            <FormAlert tone="danger" title="Sign out failed">Please try again.</FormAlert>
          </div>
        )}
      </div>
    </>
  );
}

export default SignOutButton;
