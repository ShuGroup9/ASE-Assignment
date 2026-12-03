import "server-only";
import {
  getAlertRules,
  createSupervisorAlert,
  getSupervisorAlerts,
  resolveSupervisorAlert,
} from "@/lib/s2/alert-repository";
import { getTeamById } from "@/lib/s2/team-repository";
import { getTeamActivity } from "@/lib/s2/activity-repository";
import { getAlertLevel } from "@/lib/s2/alert-service";

export async function evaluateProjectActivity(
  projectId: number,
  teamId: number
) {
  const selectedTeam = await getTeamById(teamId);

  if (!selectedTeam || selectedTeam.projectId !== projectId) {
    throw new Error("Invalid team for the selected project");
  }

  const rules = await getAlertRules(projectId);

  const rule = rules.find((rule) => rule.metric === "commits");

  if (!rule) {
    throw new Error("No commit alert rule configured for this project");
  }

  if (rule.timeWindowDays !== 7) {
    throw new Error("Demo activity only supports a 7-day time window");
  }

  const activity = await getTeamActivity(
    projectId,
    teamId,
    rule.timeWindowDays
  );

  const existingAlerts = await getSupervisorAlerts(projectId);

  for (const student of activity) {
    const level = getAlertLevel(
      student.commits,
      rule.redThreshold,
      rule.greenThreshold
    );

    const outdatedAlerts = existingAlerts.filter(
      (alert) =>
        alert.studentId === student.studentId &&
        alert.ruleId === rule.id &&
        alert.status !== "Resolved" &&
        alert.severity !== level
    );

    for (const alert of outdatedAlerts) {
      await resolveSupervisorAlert(alert.id, projectId);
    }

    if (level === "Green") {
      continue;
    }

    const threshold =
      level === "Red" ? rule.redThreshold : rule.greenThreshold;

    await createSupervisorAlert({
      studentId: student.studentId,
      projectId: projectId,
      ruleId: rule.id,
      severity: level,
      status: "Active",
      triggerCondition: `Fewer than ${threshold} commits in ${rule.timeWindowDays} days`,
      recordedActivity: student.commits,
      threshold: threshold,
    });
  }

  return activity.map((student) => ({
    ...student,
    level: getAlertLevel(
      student.commits,
      rule.redThreshold,
      rule.greenThreshold
    ),
  }));
}