/**
 * @file src/components/auth/session-requests.ts
 * @description Browser-side calls to the session endpoints.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

export const CSRF_HEADER = "x-csrf-token";

export type SignInNoticeAfterSignOut = "signed-out" | "timed-out";

const post = (url: string, csrfToken?: string) =>
  fetch(url, {
    method: "POST",
    credentials: "same-origin",
    headers: csrfToken ? { [CSRF_HEADER]: csrfToken } : undefined,
  });

// Ends the session and goes to the sign-in page. Resolves to false if the server refused.
export async function signOut(notice: SignInNoticeAfterSignOut, csrfToken?: string): Promise<boolean> {
  try {
    const response = await post("/api/auth/sign-out", csrfToken);
    if (!response.ok && response.status !== 401) return false;
  } catch {
    return false;
  }
  // Full navigation (not router.push) so the client router cache of protected pages is dropped.
  window.location.replace(`/sign-in?notice=${notice}`);
  return true;
}

export type KeepAliveResult = "ok" | "expired" | "failed";

// Extends the session's idle timeout.
export async function keepAlive(csrfToken?: string): Promise<KeepAliveResult> {
  try {
    const response = await post("/api/auth/keep-alive", csrfToken);
    if (response.ok) return "ok";
    return response.status === 401 ? "expired" : "failed";
  } catch {
    return "failed";
  }
}
