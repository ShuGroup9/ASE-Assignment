/**
 * @file src/components/auth/AdminUserTable.tsx
 * @description Admin users table; user information, role change, reset link, scheduled deletion and paging.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */
"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { UserRole, UserStatus } from "@/db/auth/schema";
import { DELETION_GRACE_DAYS } from "@/lib/auth/config";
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
  /** ISO timestamp; set while the account is waiting to be erased. */
  deletionDueAt?: string | null;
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
  /** Paging; without these the table shows `users` as the only page. */
  page?: number;
  pageSize?: number;
  total?: number;
  /** Path the filter form and page links point at. */
  basePath?: string;
  /** Shown under the heading, above the search. */
  toolbar?: ReactNode;
}

type Result = { tone: "success" | "danger"; title: string; detail?: string };

const formatTime = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric" }).format(new Date(iso));

const describeStatus = ({ status, lockedUntil, deletionDueAt }: AdminUserRow) => {
  if (deletionDueAt) return `Deleting on ${formatDate(deletionDueAt)}`;
  if (status === "locked") return lockedUntil ? `Locked until ${formatTime(lockedUntil)}` : "Locked";
  return status === "active" ? "Active" : "Disabled";
};

export function AdminUserTable({
  users,
  filters,
  csrfToken,
  page = 1,
  pageSize = Math.max(1, users.length),
  total = users.length,
  basePath = "/admin/users",
  toolbar,
}: AdminUserTableProps) {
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
    const body = (await response.json().catch(() => ({}))) as { message?: string; deletionDueAt?: string };
    return { ok: response.ok, message: body.message, deletionDueAt: body.deletionDueAt };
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

  // Schedule (or cancel) deletion. Scheduling asks first; it signs the user out at once.
  const toggleDeletion = async (user: AdminUserRow) => {
    const cancelling = Boolean(user.deletionDueAt);
    if (
      !cancelling &&
      !window.confirm(
        `Delete ${user.displayName}'s account?\n\nThey are signed out and cannot sign in from now on. ` +
          `Their personal data is erased after ${DELETION_GRACE_DAYS} days. You can cancel until then.`,
      )
    ) {
      return;
    }
    setPending(`${user.id}:delete`);
    setResult(null);
    const failed = cancelling
      ? `Could not cancel the deletion of ${user.displayName}.`
      : `Could not delete ${user.displayName}.`;
    try {
      const response = await send(`/api/admin/users/${encodeURIComponent(user.id)}/deletion`, {
        method: cancelling ? "DELETE" : "POST",
      });
      if (response.ok) {
        setResult(
          cancelling
            ? { tone: "success", title: `Deletion of ${user.displayName} cancelled.`, detail: "They can sign in again." }
            : {
                tone: "success",
                title: `${user.displayName} will be deleted on ${response.deletionDueAt ? formatDate(response.deletionDueAt) : `in ${DELETION_GRACE_DAYS} days`}.`,
                detail: "They can no longer sign in. You can cancel the deletion until then.",
              },
        );
        router.refresh();
      } else {
        setResult({ tone: "danger", title: failed, detail: response.message });
      }
    } catch {
      setResult({ tone: "danger", title: failed });
    }
    setPending(null);
  };

  const pageCount = Math.max(1, Math.ceil(total / pageSize));
  const pageHref = (target: number) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    if (target > 1) params.set("page", String(target));
    const query = params.toString();
    return query ? `${basePath}?${query}` : basePath;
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
      {toolbar}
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
                const frozen = busy || Boolean(user.deletionDueAt);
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
                        disabled={frozen}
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
                          disabled={frozen}
                        >
                          {pending === `${user.id}:role` ? "Saving..." : "Save role"}
                          <span className="visually-hidden"> for {user.displayName}</span>
                        </button>
                        <button
                          type="button"
                          className="btn-link p-0"
                          onClick={() => void sendResetLink(user)}
                          disabled={frozen}
                        >
                          {pending === `${user.id}:reset` ? "Sending..." : "Send reset link"}
                          <span className="visually-hidden"> to {user.displayName}</span>
                        </button>
                        <button
                          type="button"
                          className="btn-link p-0 fg-danger"
                          onClick={() => void toggleDeletion(user)}
                          disabled={busy}
                        >
                          {pending === `${user.id}:delete`
                            ? user.deletionDueAt ? "Cancelling..." : "Deleting..."
                            : user.deletionDueAt ? "Cancel deletion" : "Delete user"}
                          <span className="visually-hidden">{`${user.deletionDueAt ? " of" : ""} ${user.displayName}`}</span>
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

      {pageCount > 1 ? (
        <nav aria-label="User pages" className="mt-4">
          <ul className="pagination">
            <li className={`page-item${page > 1 ? "" : " disabled"}`}>
              {page > 1 ? (
                <Link className="page-link" href={pageHref(page - 1)}>Previous</Link>
              ) : (
                <span className="page-link">Previous</span>
              )}
            </li>
            <li className="page-item active">
              <span className="page-link" aria-current="page">Page {page} of {pageCount}</span>
            </li>
            <li className={`page-item${page < pageCount ? "" : " disabled"}`}>
              {page < pageCount ? (
                <Link className="page-link" href={pageHref(page + 1)}>Next</Link>
              ) : (
                <span className="page-link">Next</span>
              )}
            </li>
          </ul>
        </nav>
      ) : null}
    </>
  );
}

export default AdminUserTable;
