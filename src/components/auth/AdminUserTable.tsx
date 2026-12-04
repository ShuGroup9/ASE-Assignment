/**
 * @file src/components/auth/AdminUserTable.tsx
 * @description Admin users table; Showing user information and management options.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { UserRole, UserStatus } from "@/db/auth/schema";
import FormAlert from "./FormAlert";
import { ROLE_LABELS, ROLES } from "./roles";
import { CSRF_HEADER } from "./session-requests";

export const RESET_LINK_MINUTES = 30;

export interface AdminUserRow {
  id: string;
  displayName: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  /** ISO timestamp; set while status is "locked". */
  lockedUntil?: string | null;
}

export interface AdminUserFilters {
  q: string;
  role: UserRole | "";
}

export interface AdminUserTableProps {
  users: AdminUserRow[];
  filters: AdminUserFilters;
  /** CSRF token for the current session; sent in the x-csrf-token header. */
  csrfToken?: string;
}

type Result = { tone: "success" | "danger"; title: string; detail?: string };

const formatTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

const describeStatus = ({ status, lockedUntil }: AdminUserRow) => {
  if (status === "locked") return lockedUntil ? `Locked until ${formatTime(lockedUntil)}` : "Locked";
  return status === "active" ? "Active" : "Disabled";
};

export function AdminUserTable({ users, filters, csrfToken }: AdminUserTableProps) {
  const id = useId();
  const router = useRouter();
  const [roles, setRoles] = useState<Record<string, UserRole>>({});
  const [pending, setPending] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const alertRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (result) alertRef.current?.focus();
  }, [result]);

  const send = async (url: string, init: RequestInit) => {
    const response = await fetch(url, {
      ...init,
      credentials: "same-origin",
      headers: { "Content-Type": "application/json", ...(csrfToken ? { [CSRF_HEADER]: csrfToken } : {}) },
    });
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    return { ok: response.ok, message: body.message };
  };

  const saveRole = async (user: AdminUserRow) => {
    const role = roles[user.id] ?? user.role;
    setPending(`${user.id}:role`);
    setResult(null);
    try {
      const { ok, message } = await send(`/api/admin/users/${encodeURIComponent(user.id)}/role`, {
        method: "PATCH",
        body: JSON.stringify({ role }),
      });
      setResult(
        ok
          ? { tone: "success", title: `${user.displayName} is now ${ROLE_LABELS[role]}.` }
          : { tone: "danger", title: `Could not change the role for ${user.displayName}.`, detail: message },
      );
      if (ok) router.refresh();
    } catch {
      setResult({ tone: "danger", title: `Could not change the role for ${user.displayName}.` });
    }
    setPending(null);
  };

  const sendResetLink = async (user: AdminUserRow) => {
    setPending(`${user.id}:reset`);
    setResult(null);
    try {
      const { ok, message } = await send(`/api/admin/users/${encodeURIComponent(user.id)}/reset-link`, {
        method: "POST",
      });
      setResult(
        ok
          ? {
              tone: "success",
              title: `Reset link sent to ${user.email}.`,
              detail: `It works once and expires in ${RESET_LINK_MINUTES} minutes. You will not see the new password.`,
            }
          : { tone: "danger", title: `Could not send a reset link to ${user.email}.`, detail: message },
      );
    } catch {
      setResult({ tone: "danger", title: `Could not send a reset link to ${user.email}.` });
    }
    setPending(null);
  };

  return (
    <>
      {result ? (
        <div className="mb-4">
          <FormAlert ref={alertRef} tone={result.tone} title={result.title}>
            {result.detail ?? (result.tone === "danger" ? "Try again in a moment." : null)}
          </FormAlert>
        </div>
      ) : null}

      <h1 className="mb-4">Users</h1>
      <form method="get" className="filter-bar mb-4" role="search">
        <div className="form-field filter-grow">
          <label className="form-label" htmlFor={`${id}-q`}>Search by name or email</label>
          <input
            id={`${id}-q`}
            className="form-control"
            type="search"
            name="q"
            defaultValue={filters.q}
            autoComplete="off"
            spellCheck={false}
          />
        </div>
        <div className="form-field filter-select">
          <label className="form-label" htmlFor={`${id}-role`}>Role</label>
          <select id={`${id}-role`} className="form-control" name="role" defaultValue={filters.role}>
            <option value="">All roles</option>
            {ROLES.map((role) => (
              <option key={role} value={role}>{ROLE_LABELS[role]}</option>
            ))}
          </select>
        </div>
        <button type="submit" className="btn-solid theme-primary">Search</button>
      </form>

      <div className="table-responsive table-card">
        <table className="table md:table-stacked align-middle">
          <thead>
            <tr>
              <th scope="col">Name</th>
              <th scope="col">Email</th>
              <th scope="col">Role</th>
              <th scope="col">Status</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td colSpan={5}>No users match these filters.</td>
              </tr>
            ) : (
              users.map((user) => {
                const busy = pending?.startsWith(`${user.id}:`) ?? false;
                return (
                  <tr key={user.id}>
                    <td data-cell="Name">{user.displayName}</td>
                    <td data-cell="Email" className="text-break">{user.email}</td>
                    <td data-cell="Role">
                      <select
                        className="form-control form-control-sm"
                        aria-label={`Role for ${user.displayName}`}
                        value={roles[user.id] ?? user.role}
                        onChange={(e) => setRoles((prev) => ({ ...prev, [user.id]: e.target.value as UserRole }))}
                        disabled={busy}
                      >
                        {ROLES.map((role) => (
                          <option key={role} value={role}>{ROLE_LABELS[role]}</option>
                        ))}
                      </select>
                    </td>
                    <td data-cell="Status">{describeStatus(user)}</td>
                    <td data-cell="Actions">
                      <div className="d-flex flex-wrap gap-3">
                        <button
                          type="button"
                          className="btn-link p-0"
                          onClick={() => void saveRole(user)}
                          disabled={busy}
                        >
                          {pending === `${user.id}:role` ? "Saving..." : "Save role"}
                          <span className="visually-hidden"> for {user.displayName}</span>
                        </button>
                        <button
                          type="button"
                          className="btn-link p-0"
                          onClick={() => void sendResetLink(user)}
                          disabled={busy}
                        >
                          {pending === `${user.id}:reset` ? "Sending..." : "Send reset link"}
                          <span className="visually-hidden"> to {user.displayName}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}

export default AdminUserTable;
