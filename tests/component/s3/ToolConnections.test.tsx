/**
 * @file tests/component/s3/ToolConnections.test.tsx
 * @description Connected tools page; consent before connecting, status and last synchronised, sync and disconnect.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import ToolConnections, { type ToolView } from "@/components/s3/ToolConnections";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.resetAllMocks();
});

const answer = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }));

const notConnected = (provider: "github" | "trello", over: Partial<ToolView> = {}): ToolView => ({
  provider,
  configured: true,
  consented: false,
  connection: null,
  recentRuns: [],
  ...over,
});

const connected = (over: Partial<NonNullable<ToolView["connection"]>> = {}): ToolView => ({
  provider: "github",
  configured: true,
  consented: true,
  connection: {
    status: "connected",
    accountName: "alice",
    teamId: 9,
    teamName: "Team 9",
    resourceName: "org/repo",
    connectedAt: "2026-12-01T10:00:00Z",
    lastSyncedAt: new Date(Date.now() - 12 * 60000).toISOString(),
    lastSyncStatus: "success",
    lastSyncError: null,
    ...over,
  },
  recentRuns: [{ id: 1, trigger: "scheduled", status: "success", startedAt: "2026-12-07T10:00:00Z", itemsAdded: 4, error: null }],
});

const TEAMS = [{ id: 9, name: "Team 9", projectName: "Project" }];
const TWO_TEAMS = [...TEAMS, { id: 10, name: "Team 10", projectName: "Other project" }];

const card = (name: string) => screen.getByRole("region", { name });

describe("<ToolConnections />", () => {
  it("shows what each tool collects and why before it can be connected", () => {
    render(<ToolConnections tools={[notConnected("github"), notConnected("trello")]} csrfToken="csrf" teams={TEAMS} />);
    const github = card("GitHub");
    expect(within(github).getByText("Not connected")).toBeInTheDocument();
    expect(within(github).getByRole("heading", { name: "What EngageTrack collects from GitHub" })).toBeInTheDocument();
    expect(within(github).getByText("The contents of your code or files")).toBeInTheDocument();
    expect(within(github).getByRole("heading", { name: "Why" })).toBeInTheDocument();
    expect(within(card("Trello")).getByText(/Comment text, card descriptions/)).toBeInTheDocument();
  });

  it("keeps Connect disabled until the student agrees, then records consent and starts the connection", async () => {
    const navigate = vi.fn();
    fetchMock.mockReturnValue(answer(200, { ok: true }));
    render(<ToolConnections tools={[notConnected("github")]} csrfToken="csrf" teams={TEAMS} navigate={navigate} />);

    const connect = screen.getByRole("button", { name: "Connect GitHub" });
    expect(connect).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox", { name: /I have read what EngageTrack collects from GitHub/ }));
    expect(connect).toBeEnabled();
    fireEvent.click(connect);

    await waitFor(() => expect(navigate).toHaveBeenCalledWith("/api/connections/github/start"));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/connections/github/consent");
    expect(init).toMatchObject({ method: "POST", headers: { "x-csrf-token": "csrf" } });
  });

  it("can't connect without a team or when the tool isn't configured", () => {
    const { unmount } = render(<ToolConnections tools={[notConnected("github", { consented: true })]} csrfToken="c" teams={[]} />);
    expect(screen.getByText("You're not in a team yet")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect GitHub" })).toBeDisabled();
    unmount();
    render(<ToolConnections tools={[notConnected("github", { consented: true, configured: false })]} csrfToken="c" teams={TEAMS} />);
    expect(screen.getByRole("button", { name: "Connect GitHub" })).toBeDisabled();
  });

  it("shows the connection, last synchronised time and sync history", () => {
    render(<ToolConnections tools={[connected()]} csrfToken="c" teams={TEAMS} />);
    const github = card("GitHub");
    expect(within(github).getByText("Connected")).toBeInTheDocument();
    expect(within(github).getByText("alice")).toBeInTheDocument();
    expect(within(github).getByText("org/repo")).toBeInTheDocument();
    expect(screen.getByTestId("github-last-synced")).toHaveTextContent("12 minutes ago");
    const history = within(github).getByRole("table", { name: "Recent syncs" });
    expect(within(history).getByText("Scheduled")).toBeInTheDocument();
    expect(within(history).getByText("4")).toBeInTheDocument();
  });

  it("asks to reconnect when access was revoked", () => {
    const navigate = vi.fn();
    render(<ToolConnections tools={[connected({ status: "error", lastSyncError: "Access was revoked" })]} csrfToken="c" teams={TEAMS} navigate={navigate} />);
    expect(screen.getByText("Needs reconnecting")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Reconnect GitHub" }));
    expect(navigate).toHaveBeenCalledWith("/api/connections/github/start");
    expect(screen.getByRole("button", { name: "Sync now" })).toBeDisabled();
  });

  it("syncs on request and reports how many new items arrived", async () => {
    fetchMock.mockReturnValue(answer(200, { sync: { status: "success", added: 3 } }));
    render(<ToolConnections tools={[connected()]} csrfToken="c" teams={TEAMS} />);
    fireEvent.click(screen.getByRole("button", { name: "Sync now" }));
    expect(await screen.findByText("Synced. 3 new items.")).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/connections/github/sync");
    expect(refresh).toHaveBeenCalled();
  });

  it("disconnects, optionally deleting the collected activity", async () => {
    fetchMock.mockReturnValue(answer(200, { ok: true }));
    render(<ToolConnections tools={[connected()]} csrfToken="c" teams={TEAMS} />);
    fireEvent.click(screen.getByText("Disconnect GitHub", { selector: "summary" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Also delete the activity/ }));
    fireEvent.click(screen.getByRole("button", { name: "Disconnect GitHub" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/connections/github");
    expect(init.method).toBe("DELETE");
    expect(JSON.parse(init.body)).toEqual({ deleteActivity: true });
  });

  it("lets the student pick the team repository when none is linked", async () => {
    fetchMock.mockImplementation((url: string) =>
      url.endsWith("/resources") && fetchMock.mock.calls.length === 1
        ? answer(200, { resources: [{ id: "org/repo", name: "org/repo" }] })
        : answer(200, { ok: true }),
    );
    render(<ToolConnections tools={[connected({ resourceName: null, lastSyncedAt: null })]} csrfToken="c" teams={TEAMS} />);
    const select = screen.getByRole("combobox", { name: "Choose your team's repository" });
    await screen.findByRole("option", { name: "org/repo" });
    fireEvent.change(select, { target: { value: "org/repo" } });
    fireEvent.click(screen.getByRole("button", { name: "Link and sync" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ resourceId: "org/repo", teamId: 9 });
    expect(screen.getByTestId("github-last-synced")).toHaveTextContent("Not yet");
  });

  it("lets a student in several teams choose which team the repository is for", async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      url.endsWith("/resources") && (!init?.method || init.method === "GET")
        ? answer(200, { resources: [{ id: "org/repo", name: "org/repo" }] })
        : answer(200, { ok: true }),
    );
    render(<ToolConnections tools={[connected({ resourceName: null, lastSyncedAt: null })]} csrfToken="c" teams={TWO_TEAMS} />);
    const teamSelect = screen.getByRole("combobox", { name: "Which team is this repository for?" });
    expect(teamSelect).toHaveValue("9");
    fireEvent.change(teamSelect, { target: { value: "10" } });
    await screen.findByRole("option", { name: "org/repo" });
    fireEvent.change(screen.getByRole("combobox", { name: "Choose your team's repository" }), { target: { value: "org/repo" } });
    fireEvent.click(screen.getByRole("button", { name: "Link and sync" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const put = fetchMock.mock.calls.find(([, init]) => init?.method === "PUT");
    expect(JSON.parse(put![1].body)).toEqual({ resourceId: "org/repo", teamId: 10 });
  });

  it("lets the student change the linked team or repository", async () => {
    fetchMock.mockImplementation(() => answer(200, { resources: [{ id: "org/repo", name: "org/repo" }] }));
    render(<ToolConnections tools={[connected()]} csrfToken="c" teams={TWO_TEAMS} />);
    expect(screen.getByText("Team 9")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Change team or repository" }));
    expect(screen.getByRole("combobox", { name: "Which team is this repository for?" })).toHaveValue("9");
    await screen.findByRole("option", { name: "org/repo" });
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.getByRole("button", { name: "Sync now" })).toBeInTheDocument();
  });

  it("shows a message after returning from the tool", () => {
    render(<ToolConnections tools={[notConnected("trello")]} csrfToken="c" teams={TEAMS} flash={{ error: "cancelled", tool: "trello" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't connect Trello");
    expect(screen.getByRole("alert")).toHaveTextContent("You cancelled the connection");
  });
});
