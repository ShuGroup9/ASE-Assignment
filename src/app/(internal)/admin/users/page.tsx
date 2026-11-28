/**
 * @file src/app/(internal)/admin/users/page.tsx
 * @description /admin/users page (admin only); search filters from the URL and the users table.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import type { Metadata } from "next";
import AdminUserTable, { type AdminUserRow } from "@/components/auth/AdminUserTable";
import { isUserRole } from "@/components/auth/roles";

export const metadata: Metadata = { title: "Users" };

const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const params = await searchParams;
  const q = first(params.q).trim().slice(0, 200);
  const role = first(params.role);
  const filters = { q, role: isUserRole(role) ? role : ("" as const) };

  // TODO(auth): require an admin session, load matching users and pass the session's CSRF token.
  const users: AdminUserRow[] = [];

  return <AdminUserTable users={users} filters={filters} />;
}
