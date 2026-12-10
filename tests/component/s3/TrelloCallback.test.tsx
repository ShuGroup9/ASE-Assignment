/**
 * @file tests/component/s3/TrelloCallback.test.tsx
 * @description Trello return page; posts the token from the URL fragment, then clears it from the address bar.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import TrelloCallback from "@/components/s3/TrelloCallback";

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

describe("<TrelloCallback />", () => {
  it("sends the token and state, removes the token from the URL, then goes back", async () => {
    window.history.replaceState(null, "", "/connections/trello/callback?state=st1#token=abcdefghijklmnop1234");
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, redirectTo: "/connections?connected=trello" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const navigate = vi.fn();
    render(<TrelloCallback csrfToken="csrf" navigate={navigate} />);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/connections?connected=trello"));
    expect(window.location.hash).toBe("");
    expect(window.location.search).toBe("");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/connections/trello/callback");
    expect(JSON.parse(String(init.body))).toEqual({ token: "abcdefghijklmnop1234", state: "st1" });
  });

  it("treats a missing token as cancelled", () => {
    window.history.replaceState(null, "", "/connections/trello/callback");
    const navigate = vi.fn();
    render(<TrelloCallback csrfToken="csrf" navigate={navigate} />);
    expect(navigate).toHaveBeenCalledWith("/connections?error=cancelled&tool=trello");
  });

  it("shows the server's error", async () => {
    window.history.replaceState(null, "", "/connections/trello/callback?state=st1#token=abcdefghijklmnop1234");
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "invalid_state", message: "The connection request expired" }), { status: 400 })));
    render(<TrelloCallback csrfToken="csrf" navigate={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("The connection request expired");
  });
});
