/**
 * @file src/app/(internal)/admin/users/page.tsx
 * @description /admin/users page (admin only); search filters from the URL and the users table.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import type { Metadata } from "next";
import AdminUserTable from "@/components/auth/AdminUserTable";
import { isUserRole } from "@/components/auth/roles";
import { listUsers } from "@/lib/auth/admin";
import { requirePageSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Users" };

const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const { csrfToken } = await requirePageSession();
  const params = await searchParams;
  const q = first(params.q).trim().slice(0, 200);
  const role = first(params.role);
  const filters = { q, role: isUserRole(role) ? role : ("" as const) };

  const { rows: users } = await listUsers({ text: filters.q || undefined, role: filters.role || undefined });

  return <AdminUserTable users={users} filters={filters} csrfToken={csrfToken} />;
}
