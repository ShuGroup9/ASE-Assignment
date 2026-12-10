"use server";

import { revalidatePath } from "next/cache";
import type { CommentChange } from "@/components/s4/types";
import { requireRole } from "@/lib/auth/session";
import { changeTeamDiscussion } from "@/lib/s4/team-discussion";

export async function saveStudentDiscussion(projectId: number, teamId: number, change: CommentChange) {
  const { userId, displayName, role } = await requireRole(["student"], "/student/teams");
  const result = await changeTeamDiscussion(projectId, teamId, { id: userId, displayName, role }, change);
  if (result && change.kind !== "react") revalidatePath("/dashboard");
  return result;
}
