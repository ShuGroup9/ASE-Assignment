/**
 * @file tests/component/auth/SessionTimeoutDialog.test.tsx
 * @description SessionTimeoutDialog; when the warning opens, countdown text, activity tracking and keep-alive
 *              throttling, "Stay signed in" / ESC / "Sign out now", automatic sign-out at expiry and failure paths.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import SessionTimeoutDialog, {
  IDLE_TIMEOUT_MINUTES,
  WARNING_SECONDS,
  type SessionTimeoutDialogProps,
} from "@/components/auth/SessionTimeoutDialog";
import { keepAlive, signOut, type KeepAliveResult } from "@/components/auth/session-requests";

vi.mock("@/components/auth/session-requests", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/components/auth/session-requests")>()),
  keepAlive: vi.fn(),
  signOut: vi.fn(),
}));

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const IDLE_MS = IDLE_TIMEOUT_MINUTES * MINUTE;
const WARN_AT = IDLE_MS - WARNING_SECONDS * SECOND;

const replace = vi.fn();

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => (resolve = r));
  return { promise, resolve };
}

const advance = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));
const click = (el: HTMLElement) => act(async () => fireEvent.click(el));
const dialog = () => screen.getByRole("dialog", { hidden: true }) as HTMLDialogElement;
const isOpen = () => dialog().hasAttribute("open");
const stayButton = () => screen.getByRole("button", { name: /stay(ing)? signed in/i });
const signOutButton = () => screen.getByRole("button", { name: /sign(ing)? out/i });

function renderDialog(props: SessionTimeoutDialogProps = {}) {
  return render(<SessionTimeoutDialog csrfToken="tok-123" {...props} />);
}

async function openWarning(props?: SessionTimeoutDialogProps) {
  renderDialog(props);
  await advance(WARN_AT);
  expect(isOpen()).toBe(true);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("location", { ...window.location, replace });
  vi.mocked(keepAlive).mockResolvedValue("ok");
  vi.mocked(signOut).mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("<SessionTimeoutDialog /> defaults", () => {
  it("warns 2 minutes before a 30 minute idle timeout", () => {
    expect(IDLE_TIMEOUT_MINUTES).toBe(30);
    expect(WARNING_SECONDS).toBe(120);
  });
});

describe("<SessionTimeoutDialog /> opening", () => {
  it("is closed and makes no requests at first", async () => {
    renderDialog();
    await advance(MINUTE);

    expect(isOpen()).toBe(false);
    expect(keepAlive).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("stays closed until the warning period starts", async () => {
    renderDialog();

    await advance(WARN_AT - 2 * SECOND);
    expect(isOpen()).toBe(false);

    await advance(2 * SECOND);
    expect(isOpen()).toBe(true);
  });

  it("is a labelled, described modal dialog", async () => {
    await openWarning();

    const open = screen.getByRole("dialog");
    expect(open).toHaveAccessibleName("You will be signed out in 2 minutes");
    expect(open).toHaveAccessibleDescription(/you have not done anything for a while/i);
  });

  it("moves focus to 'Stay signed in'", async () => {
    await openWarning();

    expect(stayButton()).toHaveFocus();
  });

  it("respects custom timeout and warning lengths", async () => {
    renderDialog({ idleTimeoutMinutes: 10, warningSeconds: 30 });

    await advance(9 * MINUTE + 29 * SECOND);
    expect(isOpen()).toBe(false);

    await advance(SECOND);
    expect(isOpen()).toBe(true);
    expect(screen.getByRole("dialog")).toHaveAccessibleName("You will be signed out in 30 seconds");
  });
});

describe("<SessionTimeoutDialog /> countdown", () => {
  const title = () => screen.getByRole("heading", { level: 2 });

  it("counts down in whole minutes, rounding up, then in seconds", async () => {
    await openWarning();
    expect(title()).toHaveTextContent("You will be signed out in 2 minutes");

    await advance(SECOND); // 119s left
    expect(title()).toHaveTextContent("You will be signed out in 2 minutes");

    await advance(59 * SECOND); // 60s left
    expect(title()).toHaveTextContent("You will be signed out in 1 minute");

    await advance(SECOND); // 59s left
    expect(title()).toHaveTextContent("You will be signed out in 59 seconds");

    await advance(57 * SECOND); // 2s left
    expect(title()).toHaveTextContent("You will be signed out in 2 seconds");

    await advance(SECOND); // 1s left
    expect(title()).toHaveTextContent("You will be signed out in 1 second");
  });
});

describe("<SessionTimeoutDialog /> activity before the warning", () => {
  it.each(["pointerdown", "keydown", "scroll", "touchstart"])("restarts the idle clock on %s", async (type) => {
    renderDialog();
    await advance(20 * MINUTE);

    fireEvent(window, new Event(type));
    await advance(20 * MINUTE); // 40 min since start, 20 since activity

    expect(isOpen()).toBe(false);
    await advance(WARN_AT - 20 * MINUTE);
    expect(isOpen()).toBe(true);
  });

  it("refreshes the server session on activity, at most every 5 minutes", async () => {
    renderDialog();

    await advance(4 * MINUTE);
    fireEvent.keyDown(window);
    expect(keepAlive).not.toHaveBeenCalled();

    await advance(MINUTE);
    fireEvent.keyDown(window);
    expect(keepAlive).toHaveBeenCalledExactlyOnceWith("tok-123");

    await advance(4 * MINUTE);
    fireEvent.pointerDown(window);
    expect(keepAlive).toHaveBeenCalledTimes(1);

    await advance(MINUTE);
    fireEvent.pointerDown(window);
    expect(keepAlive).toHaveBeenCalledTimes(2);
  });

  it("signs out as timed out if a background refresh finds the session expired", async () => {
    vi.mocked(keepAlive).mockResolvedValue("expired");
    renderDialog();
    await advance(5 * MINUTE);

    await act(async () => fireEvent.keyDown(window));

    expect(signOut).toHaveBeenCalledExactlyOnceWith("timed-out", "tok-123");
  });

  it("ignores a failed background refresh", async () => {
    vi.mocked(keepAlive).mockResolvedValue("failed");
    renderDialog();
    await advance(5 * MINUTE);

    await act(async () => fireEvent.keyDown(window));
    await advance(MINUTE);

    expect(signOut).not.toHaveBeenCalled();
    expect(isOpen()).toBe(false);
  });

  it("stops listening after unmount", async () => {
    const { unmount } = renderDialog();
    await advance(5 * MINUTE);
    unmount();

    fireEvent.keyDown(window);
    await advance(IDLE_MS);

    expect(keepAlive).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });
});

describe("<SessionTimeoutDialog /> activity during the warning", () => {
  it("does not dismiss the warning or refresh the session", async () => {
    await openWarning();

    fireEvent.pointerDown(window);
    fireEvent.keyDown(window);
    await advance(SECOND);

    expect(isOpen()).toBe(true);
    expect(keepAlive).not.toHaveBeenCalled();
  });
});

describe("<SessionTimeoutDialog /> Stay signed in", () => {
  it("refreshes the session with the CSRF token and closes the warning", async () => {
    await openWarning();

    await click(stayButton());

    expect(keepAlive).toHaveBeenCalledExactlyOnceWith("tok-123");
    expect(isOpen()).toBe(false);
  });

  it("restarts the full idle period", async () => {
    await openWarning();
    await click(stayButton());

    await advance(WARN_AT - SECOND);
    expect(isOpen()).toBe(false);
    await advance(SECOND);
    expect(isOpen()).toBe(true);
    expect(signOut).not.toHaveBeenCalled();
  });

  it("is busy while the request is in flight", async () => {
    const request = deferred<KeepAliveResult>();
    vi.mocked(keepAlive).mockReturnValue(request.promise);
    await openWarning();

    fireEvent.click(stayButton());

    expect(screen.getByRole("button", { name: "Staying signed in..." })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Sign out now" })).toBeDisabled();
    await act(async () => request.resolve("ok"));
    expect(isOpen()).toBe(false);
  });

  it("explains and stays open when the server cannot be reached", async () => {
    vi.mocked(keepAlive).mockResolvedValue("failed");
    await openWarning();

    await click(stayButton());

    expect(isOpen()).toBe(true);
    expect(screen.getByRole("alert")).toHaveTextContent("We could not reach the server. Try again.");
    expect(stayButton()).toBeEnabled();
    expect(signOutButton()).toBeEnabled();
  });

  it("clears the error on retry", async () => {
    vi.mocked(keepAlive).mockResolvedValueOnce("failed").mockResolvedValueOnce("ok");
    await openWarning();
    await click(stayButton());

    await click(stayButton());

    expect(screen.queryByRole("alert", { hidden: true })).not.toBeInTheDocument();
    expect(isOpen()).toBe(false);
  });

  it("signs out as timed out when the session has already expired", async () => {
    vi.mocked(keepAlive).mockResolvedValue("expired");
    await openWarning();

    await click(stayButton());

    expect(signOut).toHaveBeenCalledExactlyOnceWith("timed-out", "tok-123");
  });
});

describe("<SessionTimeoutDialog /> ESC", () => {
  it("acts like 'Stay signed in' instead of just closing", async () => {
    await openWarning();

    const cancel = new Event("cancel", { cancelable: true });
    await act(async () => fireEvent(dialog(), cancel));

    expect(cancel.defaultPrevented).toBe(true);
    expect(keepAlive).toHaveBeenCalledExactlyOnceWith("tok-123");
    expect(isOpen()).toBe(false);
  });

  it("is ignored while a request is in flight", async () => {
    const request = deferred<KeepAliveResult>();
    vi.mocked(keepAlive).mockReturnValue(request.promise);
    await openWarning();
    fireEvent.click(stayButton());

    await act(async () => fireEvent(dialog(), new Event("cancel", { cancelable: true })));

    expect(keepAlive).toHaveBeenCalledTimes(1);
    await act(async () => request.resolve("ok"));
  });
});

describe("<SessionTimeoutDialog /> Sign out now", () => {
  it("signs out with the signed-out notice and CSRF token", async () => {
    await openWarning();

    await click(screen.getByRole("button", { name: "Sign out now" }));

    expect(signOut).toHaveBeenCalledExactlyOnceWith("signed-out", "tok-123");
  });

  it("is busy while signing out", async () => {
    vi.mocked(signOut).mockReturnValue(new Promise(() => {}));
    await openWarning();

    fireEvent.click(screen.getByRole("button", { name: "Sign out now" }));

    expect(screen.getByRole("button", { name: "Signing out..." })).toBeDisabled();
    expect(stayButton()).toBeDisabled();
  });

  it("explains and lets the user try again when sign-out fails", async () => {
    vi.mocked(signOut).mockResolvedValueOnce(false);
    await openWarning();

    await click(screen.getByRole("button", { name: "Sign out now" }));

    expect(screen.getByRole("alert")).toHaveTextContent("We could not reach the server.");
    expect(screen.getByRole("button", { name: "Sign out now" })).toBeEnabled();
    expect(replace).not.toHaveBeenCalled();

    await click(screen.getByRole("button", { name: "Sign out now" }));
    expect(signOut).toHaveBeenCalledTimes(2);
  });
});

describe("<SessionTimeoutDialog /> expiry", () => {
  it("signs out as timed out when the countdown reaches zero", async () => {
    await openWarning();

    await advance(WARNING_SECONDS * SECOND - SECOND);
    expect(signOut).not.toHaveBeenCalled();

    await advance(SECOND);
    expect(signOut).toHaveBeenCalledExactlyOnceWith("timed-out", "tok-123");
  });

  it("signs out only once even as the clock keeps ticking", async () => {
    vi.mocked(signOut).mockReturnValue(new Promise(() => {}));
    renderDialog();

    await advance(IDLE_MS + 10 * SECOND);

    expect(signOut).toHaveBeenCalledTimes(1);
  });

  it("goes to the sign-in page anyway if the server cannot be reached", async () => {
    vi.mocked(signOut).mockResolvedValue(false);
    renderDialog();

    await advance(IDLE_MS);

    expect(replace).toHaveBeenCalledExactlyOnceWith("/sign-in?notice=timed-out");
  });

  it("sends no CSRF token when none is given", async () => {
    render(<SessionTimeoutDialog />);

    await advance(IDLE_MS);

    expect(signOut).toHaveBeenCalledExactlyOnceWith("timed-out", undefined);
  });
});
