/**
 * @file src/components/s3/ToolConnections.tsx
 * @description /connections: per tool, the consent notice and Connect button, or (once connected) the linked team
 *              and repository/board, "last synchronised" status, Sync now, recent sync history and Disconnect.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */
"use client";

import { useEffect, useId, useState } from "react";
import { useRouter } from "next/navigation";
import { FormAlert } from "@/components/auth/FormAlert";
import type { ConnectionStatus, SyncStatus, SyncTrigger, ToolProvider } from "@/db/engagement/schema";
import { TOOL_NOTICES } from "@/lib/s3/providers";
import { formatDateTime, timeAgo } from "./format";
import { ToolNotice } from "./ToolNotice";
import * as api from "./requests";

export interface SyncRunView {
  id: number;
  trigger: SyncTrigger;
  status: SyncStatus;
  startedAt: string;
  itemsAdded: number;
  error: string | null;
}

export interface ToolView {
  provider: ToolProvider;
  configured: boolean;
  consented: boolean;
  connection: {
    status: ConnectionStatus;
    accountName: string | null;
    teamId: number;
    /** null if the student has since left that team. */
    teamName: string | null;
    resourceName: string | null;
    connectedAt: string;
    lastSyncedAt: string | null;
    lastSyncStatus: "success" | "failed" | null;
    lastSyncError: string | null;
  } | null;
  recentRuns: SyncRunView[];
}

export interface TeamOption {
  id: number;
  name: string;
  projectName: string;
}

export interface ToolConnectionsProps {
  tools: ToolView[];
  csrfToken: string;
  /** The student's teams; empty when they aren't in one yet (they can't connect). */
  teams: TeamOption[];
  flash?: { connected?: ToolProvider; error?: string; tool?: ToolProvider };
  /** For tests. */
  navigate?: (url: string) => void;
}

const FLASH_ERRORS: Record<string, string> = {
  cancelled: "You cancelled the connection, so nothing was connected.",
  consent_required: "Please read what this tool collects and tick the box before connecting.",
  not_configured: "This tool isn't set up on the server yet. Please tell your module leader.",
  invalid_state: "The connection request expired or didn't match. Please try again.",
  no_team: "You need to be in a team before connecting a tool.",
  unknown_team: "You're not in that team.",
};

export function ToolConnections({ tools, csrfToken, teams, flash, navigate }: ToolConnectionsProps) {
  const go = navigate ?? ((url: string) => window.location.assign(url));
  return (
    <>
      <h1 className="mb-2">Connected tools</h1>
      <p className="mb-4">
        Connect the tools your team uses so your contribution is recorded automatically.
        {teams.length === 1 ? <> Activity is collected for <strong>{teams[0].name}</strong> only.</> : null}
        {teams.length > 1 ? <> Each tool is linked to one of your teams, and activity is collected for that team only.</> : null}
      </p>
      {flash?.connected && !tools.find((t) => t.provider === flash.connected)?.connection?.resourceName && (
        <div className="mb-4">
          <FormAlert tone="success" title={`${TOOL_NOTICES[flash.connected].name} connected`}>
            Now choose your team and its {TOOL_NOTICES[flash.connected].resourceNoun} below.
          </FormAlert>
        </div>
      )}
      {flash?.error && (
        <div className="mb-4">
          <FormAlert tone="danger" title={`Couldn't connect${flash.tool ? ` ${TOOL_NOTICES[flash.tool].name}` : ""}`}>
            {FLASH_ERRORS[flash.error] ?? "Something went wrong. Please try again."}
          </FormAlert>
        </div>
      )}
      {teams.length === 0 && (
        <div className="mb-4">
          <FormAlert tone="info" title="You're not in a team yet">
            Tools can be connected once your supervisor has added you to a team.
          </FormAlert>
        </div>
      )}
      <div className="d-grid gap-4">
        {tools.map((tool) => (
          <ToolCard key={tool.provider} tool={tool} csrfToken={csrfToken} teams={teams} go={go} />
        ))}
      </div>
    </>
  );
}

export default ToolConnections;

const STATUS_BADGE: Record<ConnectionStatus | "none", { label: string; tone: string }> = {
  none: { label: "Not connected", tone: "secondary" },
  connected: { label: "Connected", tone: "success" },
  error: { label: "Needs reconnecting", tone: "danger" },
  disconnected: { label: "Disconnected", tone: "secondary" },
};

function ToolCard({ tool, csrfToken, teams, go }: { tool: ToolView; csrfToken: string; teams: TeamOption[]; go: (url: string) => void }) {
  const notice = TOOL_NOTICES[tool.provider];
  const id = useId();
  const status = tool.connection?.status ?? "none";
  const live = status === "connected" || status === "error";
  const badge = STATUS_BADGE[status];

  return (
    <section className="card" aria-labelledby={`${id}-title`}>
      <div className="card-body">
        <div className="d-flex flex-wrap align-items-center gap-2 mb-3">
          <h2 className="h4 mb-0" id={`${id}-title`}>{notice.name}</h2>
          <span className={`badge theme-${badge.tone}`}>{badge.label}</span>
        </div>
        {live && tool.connection ? (
          <ConnectedTool tool={tool} csrfToken={csrfToken} teams={teams} go={go} />
        ) : (
          <ConsentAndConnect tool={tool} csrfToken={csrfToken} canConnect={teams.length > 0} go={go} />
        )}
      </div>
    </section>
  );
}

function ConsentAndConnect({ tool, csrfToken, canConnect, go }: { tool: ToolView; csrfToken: string; canConnect: boolean; go: (url: string) => void }) {
  const notice = TOOL_NOTICES[tool.provider];
  const id = useId();
  const [agreed, setAgreed] = useState(tool.consented);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = async () => {
    setPending(true);
    setError(null);
    if (!tool.consented) {
      const result = await api.giveConsent(tool.provider, csrfToken);
      if (!result.ok) {
        setError(api.errorMessage(result));
        setPending(false);
        return;
      }
    }
    go(`/api/connections/${tool.provider}/start`);
  };

  return (
    <>
      <ToolNotice notice={notice} />
      <hr />
      {tool.connection?.status === "disconnected" && (
        <p className="fs-sm">You disconnected {notice.name}. Nothing new is collected until you connect again.</p>
      )}
      <div className="form-check mb-3">
        <input
          className="form-check-input"
          type="checkbox"
          id={`${id}-agree`}
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
          disabled={pending}
        />
        <label className="form-check-label" htmlFor={`${id}-agree`}>
          I have read what EngageTrack collects from {notice.name} and why, and I agree to connect it.
        </label>
      </div>
      {error && <p className="text-danger" role="alert">{error}</p>}
      {!tool.configured && <p className="fs-sm">{notice.name} isn&apos;t set up on the server yet.</p>}
      <button
        type="button"
        className="btn-solid theme-primary"
        disabled={!agreed || pending || !tool.configured || !canConnect}
        aria-busy={pending}
        onClick={connect}
      >
        {pending ? "Connecting..." : `Connect ${notice.name}`}
      </button>
    </>
  );
}

function ConnectedTool({ tool, csrfToken, teams, go }: { tool: ToolView; csrfToken: string; teams: TeamOption[]; go: (url: string) => void }) {
  const router = useRouter();
  const notice = TOOL_NOTICES[tool.provider];
  const c = tool.connection!;
  const [busy, setBusy] = useState<null | "sync" | "disconnect">(null);
  const [changing, setChanging] = useState(false);
  const [message, setMessage] = useState<{ tone: "success" | "danger"; text: string } | null>(null);

  const sync = async () => {
    setBusy("sync");
    setMessage(null);
    const result = await api.syncNow(tool.provider, csrfToken);
    const outcome = result.data.sync;
    if (result.ok && outcome?.status === "success") {
      setMessage({ tone: "success", text: `Synced. ${outcome.added} new item${outcome.added === 1 ? "" : "s"}.` });
    } else {
      setMessage({ tone: "danger", text: outcome?.error ?? api.errorMessage(result) });
    }
    setBusy(null);
    router.refresh();
  };

  return (
    <>
      {c.status === "error" && (
        <div className="mb-3">
          <FormAlert tone="danger" title={`${notice.name} needs reconnecting`}>
            {c.lastSyncError ?? "Access was revoked or has expired."}
          </FormAlert>
          <button type="button" className="btn-solid theme-primary mt-2" onClick={() => go(`/api/connections/${tool.provider}/start`)}>
            Reconnect {notice.name}
          </button>
        </div>
      )}
      <dl className="row mb-3">
        <dt className="col-sm-4">Account</dt>
        <dd className="col-sm-8">{c.accountName ?? "Unknown"}</dd>
        <dt className="col-sm-4">Team</dt>
        <dd className="col-sm-8">{c.resourceName ? (c.teamName ?? "A team you're no longer in") : "Not chosen yet"}</dd>
        <dt className="col-sm-4">Team {notice.resourceNoun}</dt>
        <dd className="col-sm-8">{c.resourceName ?? "Not chosen yet"}</dd>
        <dt className="col-sm-4">Last synchronised</dt>
        <dd className="col-sm-8" data-testid={`${tool.provider}-last-synced`}>
          {c.lastSyncedAt ? (
            <time dateTime={c.lastSyncedAt} title={formatDateTime(c.lastSyncedAt)}>{timeAgo(c.lastSyncedAt)}</time>
          ) : (
            "Not yet"
          )}
          {c.lastSyncStatus === "failed" && c.status !== "error" && (
            <span className="d-block text-danger fs-sm">Last attempt failed: {c.lastSyncError}</span>
          )}
        </dd>
      </dl>

      {!c.resourceName || changing ? (
        <ResourcePicker
          provider={tool.provider}
          csrfToken={csrfToken}
          teams={teams}
          initialTeamId={c.teamId}
          onCancel={changing ? () => setChanging(false) : undefined}
        />
      ) : (
        <div className="d-flex flex-wrap gap-2 mb-3">
          <button type="button" className="btn-outline theme-primary" onClick={sync} disabled={busy !== null || c.status === "error"} aria-busy={busy === "sync"}>
            {busy === "sync" ? "Syncing..." : "Sync now"}
          </button>
          <button type="button" className="btn-outline theme-secondary" onClick={() => setChanging(true)} disabled={busy !== null || c.status === "error"}>
            Change team or {notice.resourceNoun}
          </button>
        </div>
      )}
      <div aria-live="polite">{message && <p className={message.tone === "success" ? "text-success" : "text-danger"}>{message.text}</p>}</div>

      <SyncHistory runs={tool.recentRuns} />

      <details className="mt-3">
        <summary>What {notice.name} collects</summary>
        <div className="mt-2">
          <ToolNotice notice={notice} headingLevel={4} />
        </div>
      </details>

      <DisconnectForm provider={tool.provider} csrfToken={csrfToken} busy={busy} setBusy={setBusy} onDone={() => router.refresh()} />
    </>
  );
}

function ResourcePicker({
  provider,
  csrfToken,
  teams,
  initialTeamId,
  onCancel,
}: {
  provider: ToolProvider;
  csrfToken: string;
  teams: TeamOption[];
  initialTeamId: number;
  onCancel?: () => void;
}) {
  const router = useRouter();
  const notice = TOOL_NOTICES[provider];
  const id = useId();
  const [resources, setResources] = useState<{ id: string; name: string }[] | null>(null);
  const [selected, setSelected] = useState("");
  const [teamId, setTeamId] = useState(() =>
    teams.some((t) => t.id === initialTeamId) ? String(initialTeamId) : teams.length === 1 ? String(teams[0].id) : "",
  );
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.listResources(provider, csrfToken).then((result) => {
      if (cancelled) return;
      if (result.ok) setResources(result.data.resources);
      else setError(api.errorMessage(result));
    });
    return () => {
      cancelled = true;
    };
  }, [provider, csrfToken]);

  const save = async () => {
    setPending(true);
    setError(null);
    const result = await api.linkResource(provider, selected, Number(teamId), csrfToken);
    if (!result.ok) {
      setError(api.errorMessage(result));
      setPending(false);
      return;
    }
    setPending(false);
    onCancel?.();
    router.refresh();
  };

  return (
    <div className="mb-3">
      {teams.length > 1 && (
        <div className="mb-2">
          <label className="form-label" htmlFor={`${id}-team`}>
            Which team is this {notice.resourceNoun} for?
          </label>
          <select id={`${id}-team`} className="form-control" value={teamId} onChange={(e) => setTeamId(e.target.value)} disabled={pending}>
            <option value="">Select a team</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>{`${t.name} (${t.projectName})`}</option>
            ))}
          </select>
        </div>
      )}
      <label className="form-label" htmlFor={`${id}-resource`}>
        Choose your team&apos;s {notice.resourceNoun}
      </label>
      <div className="d-flex flex-wrap gap-2">
        <select
          id={`${id}-resource`}
          className="form-control"
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          disabled={!resources || pending}
        >
          <option value="">{resources ? `Select a ${notice.resourceNoun}` : "Loading..."}</option>
          {resources?.map((r) => (
            <option key={r.id} value={r.id}>{r.name}</option>
          ))}
        </select>
        <button type="button" className="btn-solid theme-primary" disabled={!selected || !teamId || pending} aria-busy={pending} onClick={save}>
          {pending ? "Linking and syncing..." : "Link and sync"}
        </button>
        {onCancel && (
          <button type="button" className="btn-outline theme-secondary" disabled={pending} onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {resources?.length === 0 && <p className="fs-sm mt-2">No {notice.resourceNoun}s found on this account.</p>}
      {error && <p className="text-danger mt-2" role="alert">{error}</p>}
    </div>
  );
}

const TRIGGER_LABELS: Record<SyncTrigger, string> = { initial: "First sync", manual: "Sync now", scheduled: "Scheduled" };
const RUN_LABELS: Record<SyncStatus, string> = { running: "Running", success: "Succeeded", failed: "Failed" };

export function SyncHistory({ runs }: { runs: SyncRunView[] }) {
  if (runs.length === 0) return <p className="fs-sm mb-0">No syncs yet.</p>;
  return (
    <div className="table-responsive">
      <table className="table align-middle fs-sm mb-0">
        <caption>Recent syncs</caption>
        <thead>
          <tr>
            <th scope="col">When</th>
            <th scope="col">Type</th>
            <th scope="col">Result</th>
            <th scope="col">New items</th>
          </tr>
        </thead>
        <tbody>
          {runs.map((run) => (
            <tr key={run.id}>
              <td>{formatDateTime(run.startedAt)}</td>
              <td>{TRIGGER_LABELS[run.trigger]}</td>
              <td>
                {RUN_LABELS[run.status]}
                {run.error && <span className="d-block text-danger">{run.error}</span>}
              </td>
              <td>{run.status === "success" ? run.itemsAdded : "-"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DisconnectForm({
  provider,
  csrfToken,
  busy,
  setBusy,
  onDone,
}: {
  provider: ToolProvider;
  csrfToken: string;
  busy: null | "sync" | "disconnect";
  setBusy: (b: null | "sync" | "disconnect") => void;
  onDone: () => void;
}) {
  const notice = TOOL_NOTICES[provider];
  const id = useId();
  const [deleteActivity, setDeleteActivity] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setBusy("disconnect");
    setError(null);
    const result = await api.disconnect(provider, deleteActivity, csrfToken);
    setBusy(null);
    if (!result.ok) {
      setError(api.errorMessage(result));
      return;
    }
    onDone();
  };

  return (
    <details className="mt-3">
      <summary>Disconnect {notice.name}</summary>
      <div className="mt-2">
        <p className="fs-sm">
          EngageTrack stops collecting from {notice.name} straight away and deletes its access token.
        </p>
        <div className="form-check mb-2">
          <input
            className="form-check-input"
            type="checkbox"
            id={`${id}-delete`}
            checked={deleteActivity}
            onChange={(e) => setDeleteActivity(e.target.checked)}
          />
          <label className="form-check-label" htmlFor={`${id}-delete`}>
            Also delete the activity already collected from {notice.name}
          </label>
        </div>
        {error && <p className="text-danger" role="alert">{error}</p>}
        <button type="button" className="btn-outline theme-danger" onClick={submit} disabled={busy !== null} aria-busy={busy === "disconnect"}>
          {busy === "disconnect" ? "Disconnecting..." : `Disconnect ${notice.name}`}
        </button>
      </div>
    </details>
  );
}
