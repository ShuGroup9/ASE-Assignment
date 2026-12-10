/**
 * @file tests/component/auth/SignOutButton.test.tsx
 * @description SignOutButton; calls signOut with the CSRF token, pending state, failure alert and retry.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import SignOutButton, { CSRF_HEADER } from "@/components/auth/SignOutButton";
import { signOut } from "@/components/auth/session-requests";

vi.mock("@/components/auth/session-requests", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/auth/session-requests")>()),
  signOut: vi.fn(),
}));

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

afterEach(() => {
  vi.resetAllMocks();
});

describe("<SignOutButton />", () => {
  it("re-exports the CSRF header name", () => {
    expect(CSRF_HEADER).toBe("x-csrf-token");
  });

  it("renders a Sign out button with the default classes", () => {
    render(<SignOutButton />);

    const button = screen.getByRole("button", { name: "Sign out" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("btn-outline", "theme-secondary", "btn-sm");
    expect(button).toBeEnabled();
  });

  it("accepts a custom className", () => {
    render(<SignOutButton className="btn-link" />);
    expect(screen.getByRole("button", { name: "Sign out" })).toHaveAttribute("class", "btn-link");
  });

  it("signs out with the CSRF token", async () => {
    vi.mocked(signOut).mockResolvedValue(true);
    render(<SignOutButton csrfToken="tok-123" />);

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Sign out" })));
    expect(signOut).toHaveBeenCalledExactlyOnceWith("signed-out", "tok-123");
  });

  it("is busy and disabled while signing out, and ignores repeat clicks", async () => {
    const pending = deferred<boolean>();
    vi.mocked(signOut).mockReturnValue(pending.promise);
    render(<SignOutButton />);

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    const button = screen.getByRole("button", { name: "Signing out..." });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    fireEvent.click(button);
    expect(signOut).toHaveBeenCalledTimes(1);

    await act(async () => pending.resolve(true));
  });

  it("stays in the pending state after success (the page is navigating away)", async () => {
    vi.mocked(signOut).mockResolvedValue(true);
    render(<SignOutButton />);

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Sign out" })));

    expect(screen.getByRole("button", { name: "Signing out..." })).toBeDisabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("shows an alert and re-enables the button when sign-out fails", async () => {
    vi.mocked(signOut).mockResolvedValue(false);
    render(<SignOutButton />);

    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Sign out" })));

    expect(screen.getByRole("alert")).toHaveTextContent("Sign out failed");
    expect(screen.getByRole("alert")).toHaveTextContent("Please try again.");
    const button = screen.getByRole("button", { name: "Sign out" });
    expect(button).toBeEnabled();
    expect(button).toHaveAttribute("aria-busy", "false");
  });

  it("clears the failure alert when retrying", async () => {
    vi.mocked(signOut).mockResolvedValueOnce(false);
    render(<SignOutButton />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Sign out" })));

    const retry = deferred<boolean>();
    vi.mocked(signOut).mockReturnValueOnce(retry.promise);
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await act(async () => retry.resolve(true));
  });
});
