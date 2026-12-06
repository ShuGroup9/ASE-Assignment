"use server";

import { getDemoSupervisorId } from "@/lib/s2/demo-supervisor";
import { getSupervisorTeams } from "@/lib/s2/team-repository";
import { updateAlertRule } from "@/lib/s2/alert-repository";
import { revalidatePath } from "next/cache";

export async function saveAlertConfiguration(
  projectId: number,
  redThreshold: number,
  greenThreshold: number
) {
  const supervisorId = getDemoSupervisorId();

  const teams = await getSupervisorTeams(supervisorId);

  if (!teams.some((team) => team.projectId === projectId)) {
    throw new Error("Access denied");
  }

  if (
    !Number.isInteger(redThreshold) ||
    !Number.isInteger(greenThreshold) ||
    redThreshold < 0 ||
    greenThreshold <= redThreshold
  ) {
    throw new Error("Invalid alert thresholds");
  }

  const updatedRules = await updateAlertRule(
    projectId,
    "commits",
    redThreshold,
    greenThreshold,
    7
  );

  if (updatedRules.length === 0) {
    throw new Error("Alert rule not found");
  }

  revalidatePath("/supervisor/activity");

  return updatedRules[0];
}