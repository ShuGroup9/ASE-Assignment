/**
 * @file tests/component/auth/InviteUserForm.test.tsx
 * @description InviteUserForm; labelled fields, request shape with the CSRF header, success (form cleared and
 *              page refreshed), account created but email not sent, and server errors.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRouter } from "next/navigation";
import InviteUserForm from "@/components/auth/InviteUserForm";

vi.mock("next/navigation", () => ({ useRouter: vi.fn() }));

const fetchMock = vi.fn<typeof fetch>();
const refresh = vi.fn();
const json = (status: number, body?: unknown) => new Response(body === undefined ? null : JSON.stringify(body), { status });

const emailInput = () => screen.getByLabelText("New user's email address");
const nameInput = () => screen.getByLabelText("New user's full name");
const roleSelect = () => screen.getByLabelText("New user's role");

async function fillAndSubmit() {
  fireEvent.change(emailInput(), { target: { value: "new.person@example.ac.uk" } });
  fireEvent.change(nameInput(), { target: { value: "New Person" } });
  fireEvent.change(roleSelect(), { target: { value: "supervisor" } });
  await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send invite" })));
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.mocked(useRouter).mockReturnValue({ refresh } as unknown as ReturnType<typeof useRouter>);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

describe("<InviteUserForm />", () => {
  it("posts the new account with the CSRF token, then clears and refreshes", async () => {
    render(<InviteUserForm csrfToken="csrf-1" />);
    fetchMock.mockResolvedValueOnce(json(201, { id: "u1", email: "new.person@example.ac.uk", inviteSent: true }));
    await fillAndSubmit();

    expect(fetchMock).toHaveBeenCalledExactlyOnceWith("/api/admin/users", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", "x-csrf-token": "csrf-1" },
      body: JSON.stringify({ email: "new.person@example.ac.uk", displayName: "New Person", role: "supervisor" }),
    });
    expect(screen.getByText("Invite sent to new.person@example.ac.uk.")).toBeInTheDocument();
    expect(emailInput()).toHaveValue("");
    expect(nameInput()).toHaveValue("");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("says so when the account was created but the email could not be sent", async () => {
    render(<InviteUserForm />);
    fetchMock.mockResolvedValueOnce(json(201, { id: "u1", email: "new.person@example.ac.uk", inviteSent: false }));
    await fillAndSubmit();
    expect(screen.getByText(/invite email could not be sent/i)).toBeInTheDocument();
  });

  it("shows the server's message when the account can't be created", async () => {
    render(<InviteUserForm />);
    fetchMock.mockResolvedValueOnce(json(409, { error: "email_taken", message: "An account with that email address already exists." }));
    await fillAndSubmit();
    expect(screen.getByRole("alert")).toHaveTextContent("An account with that email address already exists.");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("asks for both fields before sending anything", async () => {
    render(<InviteUserForm />);
    await act(async () => fireEvent.click(screen.getByRole("button", { name: "Send invite" })));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter an email address and a name.");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
