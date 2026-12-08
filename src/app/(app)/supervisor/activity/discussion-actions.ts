"use server";

import { revalidatePath } from "next/cache";
import type { CommentChange } from "@/components/s4/types";
import { requireRole } from "@/lib/auth/session";
import { changeTeamDiscussion, readTeamDiscussion } from "@/lib/s4/team-discussion";

async function requireSupervisor() {
  const { userId, displayName, role } = await requireRole(["supervisor"], "/supervisor/activity");
  return { id: userId, displayName, role };
}

export async function loadDiscussion(projectId: number, teamId: number) {
  return readTeamDiscussion(projectId, teamId, await requireSupervisor());
}

export async function saveDiscussion(projectId: number, teamId: number, change: CommentChange) {
  const result = await changeTeamDiscussion(projectId, teamId, await requireSupervisor(), change);
  if (result && change.kind !== "react") revalidatePath("/dashboard");
  return result;
}
