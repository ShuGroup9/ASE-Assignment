"use server";

import { requireDemoSupervisorAccess } from "@/lib/s2/demo-supervisor";
import { requireRole } from "@/lib/auth/session";
import { getSupervisorTeams, getTeamStudents } from "@/lib/s2/team-repository";
import { updateProjectAlertConfiguration, getSupervisorAlerts, acknowledgeSupervisorAlert } from "@/lib/s2/alert-repository";
import { revalidatePath } from "next/cache";
import { evaluateProjectActivity } from "@/lib/s2/alert-evaluation";

async function getActivitySupervisorId() {
  const { userId } = await requireRole(["supervisor"], "/supervisor/activity");
  requireDemoSupervisorAccess();
  return userId;
}
import type { ActivityMetric, ActivityTimeWindow } from "@/lib/s2/alert-types";


export async function saveAlertConfiguration(
  projectId: number,
  redThreshold: number,
  greenThreshold: number,
  metric: ActivityMetric,
  timeWindowDays: ActivityTimeWindow
) {
  const supervisorId = await getActivitySupervisorId();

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
  if (!["commits", "pullRequests", "trelloCards"].includes(metric)) {
  throw new Error("Invalid activity metric");
  }

  if (![7, 14, 30].includes(timeWindowDays)) {
    throw new Error("Invalid time window");
  }

  const updatedRules = await updateProjectAlertConfiguration(
    projectId,
    metric,
    redThreshold,
    greenThreshold,
    timeWindowDays
  );

  if (updatedRules.length === 0) {
    throw new Error("Alert rule not found");
  }

  revalidatePath("/supervisor/activity");

  return updatedRules[0];
}
export async function evaluateActivity(
  projectId:number,
  teamId:number
){
  const supervisorId = await getActivitySupervisorId();
  const teams = await getSupervisorTeams(supervisorId);
  if(
    !teams.some((team) => team.projectId === projectId && team.teamId === teamId)
  ){
  throw new Error("Access Denied");
}
  await evaluateProjectActivity(projectId, teamId);
  revalidatePath("/supervisor/activity");

}
export async function acknowledgeAlert(
  alertId:string,
  projectId: number
){
  const supervisorId = await getActivitySupervisorId();
  const teams =await getSupervisorTeams(supervisorId);
  const projectTeams = teams.filter ((team)=> team.projectId===projectId);

  if(projectTeams.length ===0){
    throw new Error("Alert not found");
  }
  const alerts = await getSupervisorAlerts(projectId);
  const alert = alerts.find((alert)=> alert.id ===alertId);
  if(!alert){
    throw new Error("Alert not found");
  }
const teamStudents = await Promise.all(projectTeams.map((team)=> getTeamStudents(team.teamId)));
const hasAccess = teamStudents.flat().some((student)=>student.studentId===alert.studentId);

if (!hasAccess){
  throw new Error("Access Denied");
}
await acknowledgeSupervisorAlert(alertId, projectId);
revalidatePath("/supervisor/activity");
}