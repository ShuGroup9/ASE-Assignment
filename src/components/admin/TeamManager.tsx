/**
 * @file src/components/admin/TeamManager.tsx
 * @description Admin UI for managing projects, teams and team members.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
"use client";

import { useEffect, useId, useRef, useState, type SubmitEvent } from "react";
import { useRouter } from "next/navigation";
import FormAlert from "@/components/auth/FormAlert";
import { ROLE_LABELS } from "@/components/auth/roles";
import { CSRF_HEADER } from "@/components/auth/session-requests";
import type { TeamAdminCandidate, TeamAdminData, TeamAdminProject, TeamAdminTeam } from "@/lib/admin/teams";

export interface TeamManagerProps extends TeamAdminData {
  /** CSRF token for the current session; sent in the x-csrf-token header. */
  csrfToken?: string;
}

type Result = { tone: "success" | "danger"; title: string; detail?: string };
type Send = (url: string, method: "POST" | "DELETE", body?: unknown) => Promise<{ ok: boolean; message?: string; data: Record<string, unknown> }>;

export function TeamManager({ projects, candidates, csrfToken }: TeamManagerProps) {
  const router = useRouter();
  const [result, setResult] = useState<Result | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result) alertRef.current?.focus();
  }, [result]);

  const send: Send = async (url, method, body) => {
    const response = await fetch(url, {
      method,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(csrfToken ? { [CSRF_HEADER]: csrfToken } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: response.ok, message: typeof data.message === "string" ? data.message : undefined, data };
  };

  /** Run one action; show its outcome and refresh the server data on success. */
  const run = async (key: string, action: () => ReturnType<Send>, success: (data: Record<string, unknown>) => Result, failure: string) => {
    setPending(key);
    setResult(null);
    try {
      const { ok, message, data } = await action();
      setResult(ok ? success(data) : { tone: "danger", title: failure, detail: message ?? "Try again in a moment." });
      if (ok) router.refresh();
      return ok;
    } catch {
      setResult({ tone: "danger", title: failure, detail: "Try again in a moment." });
      return false;
    } finally {
      setPending(null);
    }
  };

  return (
    <>
      {result ? (
        <div className="mb-4">
          <FormAlert ref={alertRef} tone={result.tone} title={result.title}>
            {result.detail}
          </FormAlert>
        </div>
      ) : null}

      <h1 className="mb-2">Teams</h1>
      <p className="mb-4">
        Put students and supervisors into teams. A student can be in one team per project; a supervisor can be in several and sees
        the students of each. Students need a team before they can connect GitHub or Trello.
      </p>

      <details className="card mb-4" open={projects.length === 0}>
        <summary className="card-header fw-semibold">Create a project</summary>
        <div className="card-body">
          <NameForm
            label="New project name"
            button="Create project"
            busy={pending === "project"}
            onSubmit={(name) =>
              run(
                "project",
                () => send("/api/admin/projects", "POST", { name }),
                () => ({ tone: "success", title: `Project "${name}" created.`, detail: "Add teams to it below." }),
                "Could not create the project.",
              )
            }
          />
        </div>
      </details>

      {projects.length === 0 ? (
        <p className="fg-2 mb-0">No projects yet. Create one to start adding teams.</p>
      ) : (
        projects.map((p) => (
          <ProjectSection key={p.id} project={p} candidates={candidates} pending={pending} run={run} send={send} />
        ))
      )}
    </>
  );
}

function ProjectSection({
  project,
  candidates,
  pending,
  run,
  send,
}: {
  project: TeamAdminProject;
  candidates: TeamAdminCandidate[];
  pending: string | null;
  run: (key: string, action: () => ReturnType<Send>, success: (data: Record<string, unknown>) => Result, failure: string) => Promise<boolean>;
  send: Send;
}) {
  const key = `project:${project.id}:team`;
  return (
    <section className="mt-5" aria-labelledby={`project-${project.id}`}>
      <div className="d-flex flex-wrap align-items-baseline justify-content-between gap-2 border-bottom pb-2 mb-4">
        <h2 className="h3 mb-0" id={`project-${project.id}`}>{project.name}</h2>
        <span className="fg-2">{countLabel(project.teams.length, "team")}</span>
      </div>
      <details className="card mb-4" open={project.teams.length === 0}>
        <summary className="card-header fw-semibold">Add a team to {project.name}</summary>
        <div className="card-body">
          <NameForm
            label={`New team name in ${project.name}`}
            button="Add team"
            busy={pending === key}
            onSubmit={(name) =>
              run(
                key,
                () => send("/api/admin/teams", "POST", { projectId: project.id, name }),
                () => ({ tone: "success", title: `Team "${name}" created in ${project.name}.` }),
                "Could not create the team.",
              )
            }
          />
        </div>
      </details>

      {project.teams.length === 0 ? (
        <p className="fg-2 mb-0">No teams in this project yet.</p>
      ) : (
        <div className="d-flex flex-column gap-4">
          {project.teams.map((t) => (
            <TeamCard
              key={t.id}
              team={t}
              projectTeamIds={project.teams.map((x) => x.id)}
              candidates={candidates}
              pending={pending}
              run={run}
              send={send}
            />
          ))}
        </div>
      )}
    </section>
  );
}

function TeamCard({
  team,
  projectTeamIds,
  candidates,
  pending,
  run,
  send,
}: {
  team: TeamAdminTeam;
  /** Every team in this team's project: a student can only be in one of them. */
  projectTeamIds: number[];
  candidates: TeamAdminCandidate[];
  pending: string | null;
  run: (key: string, action: () => ReturnType<Send>, success: (data: Record<string, unknown>) => Result, failure: string) => Promise<boolean>;
  send: Send;
}) {
  const id = useId();
  const [selected, setSelected] = useState("");
  const busy = pending?.startsWith(`team:${team.id}:`) ?? false;

  // Supervisors not in this team yet; students not in any team of this project.
  const supervisors = candidates.filter((c) => c.role === "supervisor" && !c.teamIds.includes(team.id));
  const students = candidates.filter((c) => c.role === "student" && !c.teamIds.some((t) => projectTeamIds.includes(t)));
  const name = (userId: string) => candidates.find((c) => c.userId === userId)?.displayName ?? "That person";

  const add = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selected) return;
    const who = name(selected);
    const ok = await run(
      `team:${team.id}:add`,
      () => send(`/api/admin/teams/${team.id}/members`, "POST", { userId: selected }),
      () => ({ tone: "success", title: `${who} added to ${team.name}.` }),
      `Could not add ${who} to ${team.name}.`,
    );
    if (ok) setSelected("");
  };

  const remove = (member: TeamAdminTeam["members"][number]) => {
    const student = member.role === "student";
    if (
      !window.confirm(
        `Remove ${member.displayName} from ${team.name}?` +
          (student ? "\n\nAny GitHub or Trello connection they made for this team is disconnected. Activity already collected is kept." : ""),
      )
    ) {
      return;
    }
    void run(
      `team:${team.id}:remove:${member.userId}`,
      () => send(`/api/admin/teams/${team.id}/members/${encodeURIComponent(member.userId)}`, "DELETE"),
      (data) => ({
        tone: "success",
        title: `${member.displayName} removed from ${team.name}.`,
        detail: typeof data.toolsDisconnected === "number" && data.toolsDisconnected > 0
          ? `${data.toolsDisconnected} tool connection(s) were disconnected.`
          : undefined,
      }),
      `Could not remove ${member.displayName} from ${team.name}.`,
    );
  };

  const deleteThisTeam = () => {
    if (!window.confirm(`Delete the team ${team.name}?`)) return;
    void run(
      `team:${team.id}:delete`,
      () => send(`/api/admin/teams/${team.id}`, "DELETE"),
      () => ({ tone: "success", title: `Team ${team.name} deleted.` }),
      `Could not delete ${team.name}.`,
    );
  };

  return (
    <div className="card">
      <div className="card-header flex-row flex-wrap align-items-center gap-3">
        <h3 className="h5 mb-0">{team.name}</h3>
        <span className="fg-2">{countLabel(team.members.length, "member")}</span>
        {team.members.length === 0 && !team.hasHistory ? (
          <button type="button" className="btn-link p-0 fg-danger ms-auto" onClick={deleteThisTeam} disabled={busy}>
            {pending === `team:${team.id}:delete` ? "Deleting..." : "Delete team"}
            <span className="visually-hidden"> {team.name}</span>
          </button>
        ) : null}
      </div>

      <div className="table-responsive">
        <table className="table card-table md:table-stacked align-middle">
          <caption className="visually-hidden">Members of {team.name}</caption>
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {team.members.length === 0 ? (
              <tr>
                <td colSpan={4}>Nobody is in this team yet.</td>
              </tr>
            ) : (
              team.members.map((m) => (
                <tr key={m.userId}>
                  <td data-cell="Name">{m.displayName}</td>
                  <td data-cell="Email" className="text-break">{m.email}</td>
                  <td data-cell="Role">{m.role ? ROLE_LABELS[m.role] : "-"}{m.status === "disabled" ? " (disabled)" : ""}</td>
                  <td data-cell="Actions">
                    <button type="button" className="btn-link p-0 fg-danger" onClick={() => remove(m)} disabled={busy}>
                      {pending === `team:${team.id}:remove:${m.userId}` ? "Removing..." : "Remove"}
                      <span className="visually-hidden"> {m.displayName} from {team.name}</span>
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="card-footer">
        <form className="filter-bar" onSubmit={add}>
          <div className="form-field filter-grow">
            <label className="form-label" htmlFor={`${id}-member`}>Add to {team.name}</label>
            <select id={`${id}-member`} className="form-control" value={selected} onChange={(e) => setSelected(e.target.value)} disabled={busy}>
              <option value="">Choose a person...</option>
              {supervisors.length ? (
                <optgroup label="Supervisors">
                  {supervisors.map((c) => (
                    <option key={c.userId} value={c.userId}>{c.displayName} ({c.email})</option>
                  ))}
                </optgroup>
              ) : null}
              {students.length ? (
                <optgroup label="Students without a team in this project">
                  {students.map((c) => (
                    <option key={c.userId} value={c.userId}>{c.displayName} ({c.email})</option>
                  ))}
                </optgroup>
              ) : null}
            </select>
          </div>
          <button type="submit" className="btn-solid theme-primary" disabled={busy || !selected}>
            {pending === `team:${team.id}:add` ? "Adding..." : "Add"}
          </button>
        </form>
      </div>
    </div>
  );
}

/** "1 team", "3 members" */
function countLabel(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

/** One text field and a button; clears itself after a successful submit. */
function NameForm({ label, button, busy, onSubmit }: { label: string; button: string; busy: boolean; onSubmit: (name: string) => Promise<boolean> }) {
  const id = useId();
  const [name, setName] = useState("");
  const submit = async (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    if (await onSubmit(trimmed)) setName("");
  };
  return (
    <form className="filter-bar" onSubmit={submit}>
      <div className="form-field filter-grow">
        <label className="form-label" htmlFor={`${id}-name`}>{label}</label>
        <input
          id={`${id}-name`}
          className="form-control"
          type="text"
          autoComplete="off"
          maxLength={100}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <button type="submit" className="btn-solid theme-primary" disabled={busy || !name.trim()}>
        {busy ? "Saving..." : button}
      </button>
    </form>
  );
}

export default TeamManager;
