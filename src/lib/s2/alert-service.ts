import type { SupervisorAlert } from "@/lib/s2/alert-types";
import { mockActivity } from "@/lib/s2/mock-activity";

export type AlertLevel = "Red" | "Amber" | "Green";

export function getAlertLevel(
  commits: number,
  redThreshold: number,
  greenThreshold: number
): AlertLevel {
  if (commits < redThreshold) {
    return "Red";
  }

  if (commits < greenThreshold) {
    return "Amber";
  }

  return "Green";
}
export function generateAlerts(
  redThreshold: number,
  greenThreshold: number,
  existingAlerts:SupervisorAlert[]=[]
): SupervisorAlert[] {
  const alerts: SupervisorAlert[] = [...existingAlerts];

  for (const student of mockActivity) {
    const level = getAlertLevel(
      student.commits,
      redThreshold,
      greenThreshold
    );

    if (level === "Green") {
      continue;
    }
    const alreadyExists = alerts.some(
      (alert) =>
        alert.studentId === student.studentId &&
        alert.projectId === student.projectId &&
        alert.severity === level &&
        alert.status !== "Resolved"
    );
    if(alreadyExists){
      continue;
    }

    const threshold =
      level === "Red" ? redThreshold : greenThreshold;

    alerts.push({
      id: crypto.randomUUID(),
      studentId: student.studentId,
      studentName: student.studentName,
      projectId: student.projectId,
      severity: level,
      status: "Active",
      triggerCondition: `Fewer than ${threshold} commits in 7 days`,
      recordedActivity: student.commits,
      threshold: threshold,
      createdAt: new Date().toISOString(),
    });
  }

  return alerts;
}