/**
 * @file tests/component/auth/SignInForm.test.tsx
 * @description SignInForm; fields and labels, notices, request shape, safe redirect, invalid/locked/unknown errors,
 *              focus and ARIA on failure, and the submitting state.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import SignInForm, { LOCKOUT_MINUTES, type SignInNotice } from "@/components/auth/SignInForm";

const fetchMock = vi.fn<typeof fetch>();
const assign = vi.fn();

const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const emailInput = () => screen.getByLabelText("Email address");
const passwordInput = () => screen.getByLabelText("Password");
const submitButton = () => screen.getByRole("button", { name: /sign(ing)? in/i });

function fill(email = "ada@example.ac.uk", password = "correct horse battery") {
  fireEvent.change(emailInput(), { target: { value: email } });
  fireEvent.change(passwordInput(), { target: { value: password } });
}

async function submitWith(response: Response | Error) {
  if (response instanceof Error) fetchMock.mockRejectedValueOnce(response);
  else fetchMock.mockResolvedValueOnce(response);
  fill();
  await act(async () => fireEvent.click(submitButton()));
}

const formatTime = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(date);

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("location", { ...window.location, assign });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("<SignInForm /> fields", () => {
  it("has a page heading, labelled fields and a submit button", () => {
    render(<SignInForm />);

    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
    expect(emailInput()).toHaveAttribute("type", "email");
    expect(emailInput()).toHaveAttribute("autocomplete", "username");
    expect(emailInput()).toBeRequired();
    expect(passwordInput()).toHaveAttribute("type", "password");
    expect(passwordInput()).toHaveAttribute("autocomplete", "current-password");
    expect(passwordInput()).toBeRequired();
    expect(submitButton()).toHaveAttribute("type", "submit");
  });

  it("starts without errors or invalid fields", () => {
    render(<SignInForm />);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(emailInput()).not.toHaveAttribute("aria-invalid");
    expect(passwordInput()).not.toHaveAttribute("aria-describedby");
  });

  it("tells users how to recover a forgotten password", () => {
    render(<SignInForm />);

    expect(screen.getByText(/ask an admin for a reset link/i)).toBeInTheDocument();
  });
});

describe("<SignInForm /> notices", () => {
  it.each<[SignInNotice, string, string]>([
    ["signed-out", "You have signed out.", "Sign in again to continue."],
    ["timed-out", "You were signed out because you were inactive.", "Sign in again to continue."],
    ["password-reset", "Your password has been changed.", "Sign in with your new password."],
  ])("shows the %s notice", (notice, title, detail) => {
    render(<SignInForm notice={notice} />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(title);
    expect(status).toHaveTextContent(detail);
  });

  it("uses the success tone after a password reset and info otherwise", () => {
    const { unmount } = render(<SignInForm notice="password-reset" />);
    expect(screen.getByRole("status")).toHaveClass("theme-success");
    unmount();

    render(<SignInForm notice="timed-out" />);
    expect(screen.getByRole("status")).toHaveClass("theme-info");
  });

  it("shows no notice by default", () => {
    render(<SignInForm />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("replaces the notice with the error after a failed attempt", async () => {
    render(<SignInForm notice="signed-out" />);

    await submitWith(json(401, { error: "invalid_credentials" }));

    expect(screen.queryByText("You have signed out.")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });
});

describe("<SignInForm /> submitting", () => {
  it("POSTs the trimmed email and the password as JSON", async () => {
    render(<SignInForm />);
    fetchMock.mockResolvedValueOnce(json(200, {}));

    fill("  ada@example.ac.uk  ", " pass with spaces ");
    await act(async () => fireEvent.click(submitButton()));

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/auth/sign-in", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ email: "ada@example.ac.uk", password: " pass with spaces " }),
    });
  });

  it("shows a busy state and ignores a second submit while waiting", async () => {
    let finish!: (r: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise((r) => (finish = r)));
    const { container } = render(<SignInForm />);
    fill();

    fireEvent.click(submitButton());

    expect(screen.getByRole("button", { name: "Signing in..." })).toBeDisabled();
    const form = container.querySelector("form")!;
    expect(form).toHaveAttribute("aria-busy", "true");
    fireEvent.submit(form);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => finish(json(401, {})));
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
    expect(form).toHaveAttribute("aria-busy", "false");
  });
});

describe("<SignInForm /> redirect after success", () => {
  it.each([
    ["the server's same-origin path", { redirectTo: "/admin/users?q=x" }, "/admin/users?q=x"],
    ["/dashboard when no path is given", {}, "/dashboard"],
    ["/dashboard for a protocol-relative URL", { redirectTo: "//evil.example" }, "/dashboard"],
    ["/dashboard for an absolute URL", { redirectTo: "https://evil.example/" }, "/dashboard"],
    ["/dashboard for a javascript: URL", { redirectTo: "javascript:alert(1)" }, "/dashboard"],
  ])("goes to %s", async (_, body, expected) => {
    render(<SignInForm />);

    await submitWith(json(200, body));

    expect(assign).toHaveBeenCalledExactlyOnceWith(expected);
  });

  it("goes to /dashboard when the success body is not JSON", async () => {
    render(<SignInForm />);

    await submitWith(new Response("OK", { status: 200 }));

    expect(assign).toHaveBeenCalledWith("/dashboard");
  });

  it("keeps the busy state while navigating away", async () => {
    render(<SignInForm />);

    await submitWith(json(200, {}));

    expect(screen.getByRole("button", { name: "Signing in..." })).toBeDisabled();
  });
});

describe("<SignInForm /> invalid credentials", () => {
  it("shows the error, clears only the password and moves focus to the alert", async () => {
    render(<SignInForm />);

    await submitWith(json(401, { error: "invalid_credentials" }));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Email or password is incorrect.");
    expect(alert).toHaveTextContent("Check them and try again.");
    expect(alert).toHaveFocus();
    expect(emailInput()).toHaveValue("ada@example.ac.uk");
    expect(passwordInput()).toHaveValue("");
    expect(assign).not.toHaveBeenCalled();
  });

  it("marks both fields invalid and describes them with the error", async () => {
    render(<SignInForm />);

    await submitWith(json(401, {}));

    for (const input of [emailInput(), passwordInput()]) {
      expect(input).toHaveAttribute("aria-invalid", "true");
      expect(input).toHaveClass("is-invalid");
      expect(input).toHaveAccessibleDescription(/email or password is incorrect/i);
    }
  });

  it("treats error=invalid_credentials as invalid whatever the status", async () => {
    render(<SignInForm />);

    await submitWith(json(400, { error: "invalid_credentials" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Email or password is incorrect.");
  });

  it.each([
    [3, ` 3 attempts left before a ${LOCKOUT_MINUTES}-minute lock.`],
    [1, ` 1 attempt left before a ${LOCKOUT_MINUTES}-minute lock.`],
  ])("warns when %i attempt(s) remain", async (attemptsRemaining, warning) => {
    render(<SignInForm />);

    await submitWith(json(401, { attemptsRemaining }));

    expect(screen.getByRole("alert")).toHaveTextContent(warning.trim());
  });

  it("gives no attempts warning when none remain or the count is missing", async () => {
    render(<SignInForm />);

    await submitWith(json(401, { attemptsRemaining: 0 }));
    expect(screen.getByRole("alert")).not.toHaveTextContent(/attempt/);

    await submitWith(json(401, {}));
    expect(screen.getByRole("alert")).not.toHaveTextContent(/attempt/);
  });
});

describe("<SignInForm /> locked account", () => {
  it("shows the unlock time when the server gives one", async () => {
    const lockedUntil = new Date("2026-11-29T14:45:00Z");
    render(<SignInForm />);

    await submitWith(json(423, { error: "locked", lockedUntil: lockedUntil.toISOString() }));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent(`Account locked until ${formatTime(lockedUntil)}.`);
    expect(alert).toHaveTextContent("You can try again after this time.");
    expect(alert).toHaveFocus();
    expect(emailInput()).toHaveAttribute("aria-invalid", "true");
  });

  it.each([
    ["no time", {}],
    ["an unparseable time", { lockedUntil: "not-a-date" }],
  ])("falls back to the lockout length when the server gives %s", async (_, body) => {
    render(<SignInForm />);

    await submitWith(json(423, body));

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("Account locked.");
    expect(alert).toHaveTextContent(`You can try again in ${LOCKOUT_MINUTES} minutes.`);
  });

  it("treats error=locked as locked whatever the status", async () => {
    render(<SignInForm />);

    await submitWith(json(403, { error: "locked" }));

    expect(screen.getByRole("alert")).toHaveTextContent("Account locked.");
  });
});

describe("<SignInForm /> unexpected failures", () => {
  it.each([
    ["a server error", json(500, { error: "boom" })],
    ["a non-JSON error body", new Response("<html>", { status: 502 })],
    ["a network failure", new TypeError("Failed to fetch")],
  ])("shows a generic error for %s, without marking the fields invalid", async (_, response) => {
    render(<SignInForm />);

    await submitWith(response);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("We could not sign you in.");
    expect(alert).toHaveFocus();
    expect(emailInput()).not.toHaveAttribute("aria-invalid");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("clears the previous error when submitting again", async () => {
    render(<SignInForm />);
    await submitWith(json(500, {}));

    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    fill();
    fireEvent.click(submitButton());

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
