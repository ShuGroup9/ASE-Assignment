import "server-only";
import { db } from "@/db/client";
import { alertRule, supervisorAlert } from "@/db/engagement/schema";
import { and, eq } from "drizzle-orm";

export async function getAlertRules(projectId: number) {
  return db("engagement")
    .select()
    .from(alertRule)
    .where(eq(alertRule.projectId, projectId));
}

export async function updateAlertRule(
  projectId: number,
  metric: string,
  redThreshold: number,
  greenThreshold: number,
  timeWindowDays: number
) {
  return db("engagement")
    .update(alertRule)
    .set({
      redThreshold,
      greenThreshold,
      timeWindowDays,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(alertRule.projectId, projectId),
        eq(alertRule.metric, metric)
      )
    )
    .returning();
}
export async function updateProjectAlertConfiguration(
  projectId: number,
  metric: string,
  redThreshold: number,
  greenThreshold: number,
  timeWindowDays: number
) {
  const rules = await getAlertRules(projectId);

  if (rules.length > 1) {
    throw new Error("Expected one alert rule for this project");
  }

  if (rules.length === 0) {
    return db("engagement")
      .insert(alertRule)
      .values({
        projectId,
        metric,
        redThreshold,
        greenThreshold,
        timeWindowDays,
      })
      .returning();
  }

  return db("engagement")
    .update(alertRule)
    .set({
      metric,
      redThreshold,
      greenThreshold,
      timeWindowDays,
      updatedAt: new Date(),
    })
    .where(
      and(
        eq(alertRule.projectId, projectId),
        eq(alertRule.id, rules[0].id)
      )
    )
    .returning();
}
export async function getSupervisorAlerts(projectId: number) {
  return db("engagement")
    .select()
    .from(supervisorAlert)
    .where(eq(supervisorAlert.projectId, projectId));
}
export async function createSupervisorAlert(
  alert: typeof supervisorAlert.$inferInsert
) {
  return db("engagement")
    .insert(supervisorAlert)
    .values(alert)
    .onConflictDoNothing()
    .returning();
}
export async function acknowledgeSupervisorAlert(
  alertId: string,
  projectId: number
) {
  return db("engagement")
    .update(supervisorAlert)
    .set({
      status: "Acknowledged",
      acknowledgedAt: new Date(),
    })
    .where(
      and(
        eq(supervisorAlert.id, alertId),
        eq(supervisorAlert.projectId, projectId),
        eq(supervisorAlert.status, "Active")
      )
    )
    .returning();
}
export async function resolveSupervisorAlert(
  alertId: string,
  projectId: number
) {
  return db("engagement")
    .update(supervisorAlert)
    .set({
      status: "Resolved",
    })
    .where(
      and(
        eq(supervisorAlert.id, alertId),
        eq(supervisorAlert.projectId, projectId)
      )
    )
    .returning();
}