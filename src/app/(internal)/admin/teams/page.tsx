/**
 * @file src/app/(internal)/admin/teams/page.tsx
 * @description /admin/teams page (admin only); projects, teams and who is in them.
 * @owner Kuba Gorski (@gitbob2000)
 * @slice Slice1
 */

import type { Metadata } from "next";
import TeamManager from "@/components/admin/TeamManager";
import { getTeamAdminData } from "@/lib/admin/teams";
import { requirePageSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Teams" };

export default async function AdminTeamsPage() {
  const { csrfToken } = await requirePageSession();
  const data = await getTeamAdminData();
  return <TeamManager {...data} csrfToken={csrfToken} />;
}
