/**
 * @file src/components/s3/TrelloCallback.tsx
 * @description Reads the Trello token from the URL fragment (never sent to any server by the browser),
 *              removes it from the address bar, and posts it with the state to finish connecting.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */
"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { FormAlert } from "@/components/auth/FormAlert";
import { errorMessage, sendTrelloToken } from "./requests";

export function TrelloCallback({ csrfToken, navigate }: { csrfToken: string; navigate?: (url: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(window.location.hash.slice(1)).get("token");
    const state = new URLSearchParams(window.location.search).get("state");
    window.history.replaceState(null, "", window.location.pathname);
    if (!token || !state) {
      // Trello sends no token when the student pressed "Deny".
      (navigate ?? window.location.replace.bind(window.location))("/connections?error=cancelled&tool=trello");
      return;
    }
    sendTrelloToken(token, state, csrfToken).then((result) => {
      if (result.ok) (navigate ?? window.location.replace.bind(window.location))(result.data.redirectTo);
      else setError(errorMessage(result));
    });
  }, [csrfToken, navigate]);

  return (
    <>
      <h1 className="mb-4">Connecting Trello</h1>
      {error ? (
        <>
          <FormAlert tone="danger" title="Couldn't connect Trello">{error}</FormAlert>
          <Link className="btn-solid theme-primary mt-3" href="/connections">Back to connected tools</Link>
        </>
      ) : (
        <p role="status">Finishing the connection...</p>
      )}
    </>
  );
}

export default TrelloCallback;
