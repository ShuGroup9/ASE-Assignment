/**
 * @file src/app/(internal)/admin/users/page.tsx
 * @description /admin/users page (admin only); invite form, search filters from the URL and the users table.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import type { Metadata } from "next";
import AdminUserTable from "@/components/auth/AdminUserTable";
import InviteUserForm from "@/components/auth/InviteUserForm";
import { isUserRole } from "@/components/auth/roles";
import { listUsers, USERS_PAGE_SIZE } from "@/lib/auth/admin";
import { requirePageSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Users" };

const first = (value: string | string[] | undefined) => (typeof value === "string" ? value : "");

export default async function AdminUsersPage({ searchParams }: PageProps<"/admin/users">) {
  const { csrfToken } = await requirePageSession();
  const params = await searchParams;
  const q = first(params.q).trim().slice(0, 200);
  const role = first(params.role);
  const filters = { q, role: isUserRole(role) ? role : ("" as const) };
  const requested = Number.parseInt(first(params.page), 10);
  const page = Number.isSafeInteger(requested) && requested > 0 ? requested : 1;

  const { rows: users, total } = await listUsers({
    text: filters.q || undefined,
    role: filters.role || undefined,
    page,
  });

  return (
    <AdminUserTable
      users={users}
      filters={filters}
      csrfToken={csrfToken}
      page={page}
      pageSize={USERS_PAGE_SIZE}
      total={total}
      toolbar={<InviteUserForm csrfToken={csrfToken} />}
    />
  );
}
