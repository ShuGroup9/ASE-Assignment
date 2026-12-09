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

  if (rules.length !== 1) {
  throw new Error("Expected one alert rule for this project");
}

const rule = rules[0];
const metric = rule.metric;

if (
  metric !== "commits" &&
  metric !== "pullRequests" &&
  metric !== "trelloCards"
) {
  throw new Error("Invalid activity metric");
}

if (![7, 14, 30].includes(rule.timeWindowDays)) {
  throw new Error("Invalid time window");
}

const metricLabels = {
  commits: "commits",
  pullRequests: "pull requests",
  trelloCards: "Trello cards",
};

const metricLabel = metricLabels[metric];

  const activity = await getTeamActivity(
    projectId,
    teamId,
    rule.timeWindowDays
  );

  const existingAlerts = await getSupervisorAlerts(projectId);

  for (const student of activity) {
    const available =
      metric === "trelloCards"
        ? student.trelloAvailable
        : student.githubAvailable;

    if (!available) {
      continue;
    }

    const recordedActivity = student[metric];

    const level = getAlertLevel(
      recordedActivity,
      rule.redThreshold,
      rule.greenThreshold
    );

    const threshold = level === "Red" ? rule.redThreshold : rule.greenThreshold;

    const triggerCondition = `Fewer than ${threshold} ${metricLabel} in ${rule.timeWindowDays} days`;

    const outdatedAlerts = existingAlerts.filter(
      (alert) =>
        alert.studentId === student.studentId &&
        alert.ruleId === rule.id &&
        alert.status !== "Resolved" &&
        (
          alert.severity !== level ||
          alert.triggerCondition !== triggerCondition
        )
    );

    for (const alert of outdatedAlerts) {
      await resolveSupervisorAlert(alert.id, projectId);
    }

    if (level === "Green") {
      continue;
    }

    

    await createSupervisorAlert({
      studentId: student.studentId,
      projectId: projectId,
      ruleId: rule.id,
      severity: level,
      status: "Active",
      triggerCondition: triggerCondition,
      recordedActivity: recordedActivity,
      threshold: threshold,
    });
  }

  return activity.map((student) => {
    const available =
      metric === "trelloCards"
        ? student.trelloAvailable
        : student.githubAvailable;

    return {
      ...student,
      level: available
        ? getAlertLevel(
            student[metric],
            rule.redThreshold,
            rule.greenThreshold
          )
        : "Unavailable",
    };
  });
}