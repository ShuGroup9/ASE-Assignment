/**
 * @file tests/component/auth/ResetPasswordForm.test.tsx
 * @description ResetPasswordForm; client-side validation and focus, request shape, redirect on success,
 *              expired/used link, weak password and unknown errors, submitting state.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRouter } from "next/navigation";
import ResetPasswordForm, { MIN_PASSWORD_LENGTH } from "@/components/auth/ResetPasswordForm";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

const fetchMock = vi.fn<typeof fetch>();
const push = vi.fn();

const STRONG = "purple elephant tuesday";
const json = (status: number, body?: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status });

const passwordInput = () => screen.getByLabelText("New password");
const confirmInput = () => screen.getByLabelText("Confirm new password");
const submitButton = () => screen.getByRole("button", { name: /set new password|saving/i });

async function submit(password: string, confirm = password) {
  fireEvent.change(passwordInput(), { target: { value: password } });
  fireEvent.change(confirmInput(), { target: { value: confirm } });
  await act(async () => fireEvent.click(submitButton()));
}

async function submitWith(response: Response | Error) {
  if (response instanceof Error) fetchMock.mockRejectedValueOnce(response);
  else fetchMock.mockResolvedValueOnce(response);
  await submit(STRONG);
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.mocked(useRouter).mockReturnValue({ push } as unknown as ReturnType<typeof useRouter>);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("<ResetPasswordForm /> fields", () => {
  it("has a page heading, labelled password fields and a submit button", () => {
    render(<ResetPasswordForm token="t" />);

    expect(screen.getByRole("heading", { level: 1, name: "Reset password" })).toBeInTheDocument();
    for (const input of [passwordInput(), confirmInput()]) {
      expect(input).toHaveAttribute("type", "password");
      expect(input).toHaveAttribute("autocomplete", "new-password");
      expect(input).toBeRequired();
    }
    expect(submitButton()).toHaveAttribute("type", "submit");
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "/sign-in");
  });

  it("describes the password field with the length hint", () => {
    render(<ResetPasswordForm token="t" />);
    expect(passwordInput()).toHaveAccessibleDescription(new RegExp(`At least ${MIN_PASSWORD_LENGTH} characters`));
    expect(passwordInput()).not.toHaveAttribute("aria-invalid");
  });
});

describe("<ResetPasswordForm /> validation", () => {
  it("rejects a short password, focuses it and does not submit", async () => {
    render(<ResetPasswordForm token="t" />);

    await submit("a".repeat(MIN_PASSWORD_LENGTH - 1));

    expect(passwordInput()).toHaveAttribute("aria-invalid", "true");
    expect(passwordInput()).toHaveClass("is-invalid");
    expect(passwordInput()).toHaveAccessibleDescription(
      new RegExp(`Use at least ${MIN_PASSWORD_LENGTH} characters\\..*At least ${MIN_PASSWORD_LENGTH} characters`),
    );
    expect(passwordInput()).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("accepts a password of exactly the minimum length", async () => {
    fetchMock.mockResolvedValueOnce(json(204));
    render(<ResetPasswordForm token="t" />);

    await submit("a".repeat(MIN_PASSWORD_LENGTH));

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects mismatched passwords and focuses the confirmation", async () => {
    render(<ResetPasswordForm token="t" />);

    await submit(STRONG, `${STRONG}!`);

    expect(confirmInput()).toHaveAttribute("aria-invalid", "true");
    expect(confirmInput()).toHaveAccessibleDescription("The passwords do not match.");
    expect(confirmInput()).toHaveFocus();
    expect(passwordInput()).not.toHaveAttribute("aria-invalid");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("shows both errors at once and focuses the first", async () => {
    render(<ResetPasswordForm token="t" />);

    await submit("short", "different");

    expect(screen.getByText(`Use at least ${MIN_PASSWORD_LENGTH} characters.`)).toBeInTheDocument();
    expect(screen.getByText("The passwords do not match.")).toBeInTheDocument();
    expect(passwordInput()).toHaveFocus();
  });

  it("clears earlier errors once the input is fixed", async () => {
    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    render(<ResetPasswordForm token="t" />);
    await submit("short", "different");

    await submit(STRONG);

    expect(passwordInput()).not.toHaveAttribute("aria-invalid");
    expect(confirmInput()).not.toHaveAttribute("aria-invalid");
    expect(screen.queryByText("The passwords do not match.")).not.toBeInTheDocument();
  });
});

describe("<ResetPasswordForm /> submitting", () => {
  it("POSTs the token and new password as JSON", async () => {
    fetchMock.mockResolvedValueOnce(json(204));
    render(<ResetPasswordForm token="tok/abc" />);

    await submit(STRONG);

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/auth/reset-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      body: JSON.stringify({ token: "tok/abc", password: STRONG }),
    });
  });

  it("goes to sign-in with the password-reset notice on success", async () => {
    render(<ResetPasswordForm token="t" />);

    await submitWith(json(204));

    expect(push).toHaveBeenCalledExactlyOnceWith("/sign-in?notice=password-reset");
  });

  it("shows a busy state and ignores a second submit while waiting", async () => {
    let finish!: (r: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise((r) => (finish = r)));
    const { container } = render(<ResetPasswordForm token="t" />);

    await submit(STRONG);

    expect(screen.getByRole("button", { name: "Saving..." })).toBeDisabled();
    const form = container.querySelector("form")!;
    expect(form).toHaveAttribute("aria-busy", "true");
    fireEvent.submit(form);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await act(async () => finish(json(500)));
    expect(screen.getByRole("button", { name: "Set new password" })).toBeEnabled();
  });
});

describe("<ResetPasswordForm /> expired or used link", () => {
  it.each([
    ["HTTP 410", json(410)],
    ["error=token_invalid", json(400, { error: "token_invalid" })],
  ])("replaces the form with an explanation on %s", async (_, response) => {
    render(<ResetPasswordForm token="t" />);

    await submitWith(response);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("This reset link has expired or has already been used.");
    expect(alert).toHaveTextContent("Ask an admin to send you a new reset link.");
    expect(alert).toHaveFocus();
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Reset password" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to sign in" })).toHaveAttribute("href", "/sign-in");
    expect(push).not.toHaveBeenCalled();
  });
});

describe("<ResetPasswordForm /> weak password from the server", () => {
  it("shows the server's message on the password field and focuses it", async () => {
    render(<ResetPasswordForm token="t" />);

    await submitWith(json(400, { error: "weak_password", message: "This password is too common." }));

    expect(passwordInput()).toHaveAttribute("aria-invalid", "true");
    expect(passwordInput()).toHaveAccessibleDescription(/This password is too common\./);
    expect(passwordInput()).toHaveFocus();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("uses a default message when the server gives none", async () => {
    render(<ResetPasswordForm token="t" />);

    await submitWith(json(400));

    expect(screen.getByText("Choose a stronger password.")).toBeInTheDocument();
  });

  it("treats error=weak_password as weak whatever the status", async () => {
    render(<ResetPasswordForm token="t" />);

    await submitWith(json(422, { error: "weak_password" }));

    expect(screen.getByText("Choose a stronger password.")).toBeInTheDocument();
  });
});

describe("<ResetPasswordForm /> unexpected failures", () => {
  it.each([
    ["a server error", json(500)],
    ["a non-JSON error body", new Response("<html>", { status: 502 })],
    ["a network failure", new TypeError("Failed to fetch")],
  ])("shows a generic error above the form for %s", async (_, response) => {
    render(<ResetPasswordForm token="t" />);

    await submitWith(response);

    const alert = screen.getByRole("alert");
    expect(alert).toHaveTextContent("We could not change your password.");
    expect(alert).toHaveFocus();
    expect(passwordInput()).toHaveValue(STRONG);
    expect(screen.getByRole("button", { name: "Set new password" })).toBeEnabled();
  });

  it("clears the generic error when submitting again", async () => {
    render(<ResetPasswordForm token="t" />);
    await submitWith(json(500));

    fetchMock.mockReturnValueOnce(new Promise(() => {}));
    await submit(STRONG);

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("<ResetPasswordForm mode=\"welcome\" /> (invite links)", () => {
  it("is worded for a new account choosing its first password", () => {
    render(<ResetPasswordForm token="t" mode="welcome" />);

    expect(screen.getByRole("heading", { level: 1, name: "Set your password" })).toBeInTheDocument();
    expect(screen.getByText(/choose a password to activate your account/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Set password" })).toHaveAttribute("type", "submit");
  });

  it("explains an expired invite link", async () => {
    render(<ResetPasswordForm token="t" mode="welcome" />);
    fetchMock.mockResolvedValueOnce(json(410, { error: "token_invalid" }));
    fireEvent.change(passwordInput(), { target: { value: STRONG } });
    fireEvent.change(confirmInput(), { target: { value: STRONG } });
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Set password" })));

    expect(screen.getByText("This invite link has expired or has already been used.")).toBeInTheDocument();
  });
});
