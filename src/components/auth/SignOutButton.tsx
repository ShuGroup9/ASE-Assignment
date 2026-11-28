/**
 * @file src/components/auth/SignOutButton.tsx
 * @description "Sign out" button for the signed-in header.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
"use client";

import { useState } from "react";
import { FormAlert } from "./FormAlert";
import { signOut } from "./session-requests";

export { CSRF_HEADER } from "./session-requests";

export interface SignOutButtonProps {
  /** CSRF token for the current session; sent in the x-csrf-token header. */
  csrfToken?: string;
  className?: string;
}

export function SignOutButton({ csrfToken, className = "btn-outline theme-secondary btn-sm" }: SignOutButtonProps) {
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  const onClick = async () => {
    if (pending) return;
    setPending(true);
    setFailed(false);
    if (await signOut("signed-out", csrfToken)) return;
    setFailed(true);
    setPending(false);
  };

  return (
    <>
      <button type="button" className={className} onClick={onClick} disabled={pending} aria-busy={pending}>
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
