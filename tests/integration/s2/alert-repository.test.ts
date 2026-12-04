import { describe, expect, it, vi } from "vitest";
import { project, alertRule, supervisorAlert } from "@/db/engagement/schema";
import { useTestDatabase } from "../../helpers/db";
import {
  getAlertRules,
  updateAlertRule,
  createSupervisorAlert,
  acknowledgeSupervisorAlert,
  getSupervisorAlerts,
  resolveSupervisorAlert,
} from "@/lib/s2/alert-repository";
import { db } from "@/db/client";

vi.mock("@/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/db/client")>();

  return {
    ...actual,
    db: vi.fn(),
  };
});

describe("S2 alert repository", () => {
  const t = useTestDatabase("engagement");

  it("retrieves the configured alert thresholds for a project", async () => {
    vi.mocked(db).mockReturnValue(t.db);

    const [testProject] = await t.db
      .insert(project)
      .values({
        name: "Test Project",
      })
      .returning();

    await t.db.insert(alertRule).values({
      projectId: testProject.id,
      metric: "commits",
      redThreshold: 10,
      greenThreshold: 20,
      timeWindowDays: 7,
    });

    const rules = await getAlertRules(testProject.id);

    expect(rules).toHaveLength(1);

    expect(rules[0]).toMatchObject({
      projectId: testProject.id,
      metric: "commits",
      redThreshold: 10,
      greenThreshold: 20,
      timeWindowDays: 7,
    });
  });

  it("updates and persists the alert thresholds", async () => {
    vi.mocked(db).mockReturnValue(t.db);

    const [testProject] = await t.db
      .insert(project)
      .values({
        name: "Test Project",
      })
      .returning();

    await t.db.insert(alertRule).values({
      projectId: testProject.id,
      metric: "commits",
      redThreshold: 10,
      greenThreshold: 20,
      timeWindowDays: 7,
    });

    await updateAlertRule(
      testProject.id,
      "commits",
      15,
      30,
      14
    );

    const rules = await getAlertRules(testProject.id);

    expect(rules).toHaveLength(1);

    expect(rules[0]).toMatchObject({
      redThreshold: 15,
      greenThreshold: 30,
      timeWindowDays: 14,
    });
  });

  it("rejects invalid alert thresholds", async () => {
    vi.mocked(db).mockReturnValue(t.db);

    const [testProject] = await t.db
      .insert(project)
      .values({
        name: "Test Project",
      })
      .returning();

    await t.db.insert(alertRule).values({
      projectId: testProject.id,
      metric: "commits",
      redThreshold: 10,
      greenThreshold: 20,
      timeWindowDays: 7,
    });

    await expect(
      updateAlertRule(testProject.id, "commits", 30, 20, 7)
    ).rejects.toThrow();

    const rules = await getAlertRules(testProject.id);

    expect(rules).toHaveLength(1);

    expect(rules[0]).toMatchObject({
      redThreshold: 10,
      greenThreshold: 20,
      timeWindowDays: 7,
    });
  });
    it("prevents duplicate unresolved supervisor alerts", async () => {
    vi.mocked(db).mockReturnValue(t.db);

    const [testProject] = await t.db
      .insert(project)
      .values({
        name: "Test Project",
      })
      .returning();

    const [rule] = await t.db
      .insert(alertRule)
      .values({
        projectId: testProject.id,
      })
      .returning();

    const alert = {
      studentId: "00000000-0000-4000-8000-000000000001",
      projectId: testProject.id,
      ruleId: rule.id,
      severity: "Red",
      status: "Active",
      triggerCondition: "Fewer than 10 commits in 7 days",
      recordedActivity: 5,
      threshold: 10,
    };

    const firstAlert = await createSupervisorAlert(alert);
    const duplicateAlert = await createSupervisorAlert(alert);

    expect(firstAlert).toHaveLength(1);
    expect(duplicateAlert).toHaveLength(0);

    const alerts = await t.db.select().from(supervisorAlert);

    expect(alerts).toHaveLength(1);
  });
    it("acknowledges and persists a supervisor alert", async () => {
    vi.mocked(db).mockReturnValue(t.db);

    const [testProject] = await t.db
      .insert(project)
      .values({
        name: "Test Project",
      })
      .returning();

    const [rule] = await t.db
      .insert(alertRule)
      .values({
        projectId: testProject.id,
      })
      .returning();

    const alert = {
      studentId: "00000000-0000-4000-8000-000000000001",
      projectId: testProject.id,
      ruleId: rule.id,
      severity: "Red",
      status: "Active",
      triggerCondition: "Fewer than 10 commits in 7 days",
      recordedActivity: 5,
      threshold: 10,
    };

    const [createdAlert] = await createSupervisorAlert(alert);

    expect(createdAlert.status).toBe("Active");
    expect(createdAlert.acknowledgedAt).toBeNull();

    await acknowledgeSupervisorAlert(
      createdAlert.id,
      testProject.id
    );

    const alerts = await getSupervisorAlerts(testProject.id);

    expect(alerts).toHaveLength(1);
    expect(alerts[0].id).toBe(createdAlert.id);
    expect(alerts[0].status).toBe("Acknowledged");
    expect(alerts[0].acknowledgedAt).toBeInstanceOf(Date);
  });
  it("allows a new alert after the previous alert is resolved", async () => {
    vi.mocked(db).mockReturnValue(t.db);

    const [testProject] = await t.db
      .insert(project)
      .values({
        name: "Test Project",
      })
      .returning();

    const [rule] = await t.db
      .insert(alertRule)
      .values({
        projectId: testProject.id,
      })
      .returning();

    const alert = {
      studentId: "00000000-0000-4000-8000-000000000001",
      projectId: testProject.id,
      ruleId: rule.id,
      severity: "Red",
      status: "Active",
      triggerCondition: "Fewer than 10 commits in 7 days",
      recordedActivity: 5,
      threshold: 10,
    };

    const [createdAlert] = await createSupervisorAlert(alert);

    await resolveSupervisorAlert(
      createdAlert.id,
      testProject.id
    );

    const resolvedAlerts = await getSupervisorAlerts(testProject.id);

    expect(resolvedAlerts[0].status).toBe("Resolved");

    const newAlert = await createSupervisorAlert(alert);

    expect(newAlert).toHaveLength(1);
    expect(newAlert[0].id).not.toBe(createdAlert.id);
    expect(newAlert[0].status).toBe("Active");

    const alerts = await getSupervisorAlerts(testProject.id);

    expect(alerts).toHaveLength(2);
  });

  it("prevents duplicate alerts after acknowledgement", async () => {
    vi.mocked(db).mockReturnValue(t.db);

    const [testProject] = await t.db
      .insert(project)
      .values({
        name: "Test Project",
      })
      .returning();

    const [rule] = await t.db
      .insert(alertRule)
      .values({
        projectId: testProject.id,
      })
      .returning();

    const alert = {
      studentId: "00000000-0000-4000-8000-000000000001",
      projectId: testProject.id,
      ruleId: rule.id,
      severity: "Red",
      status: "Active",
      triggerCondition: "Fewer than 10 commits in 7 days",
      recordedActivity: 5,
      threshold: 10,
    };

    const [createdAlert] = await createSupervisorAlert(alert);

    await acknowledgeSupervisorAlert(
      createdAlert.id,
      testProject.id
    );

    const duplicateAlert = await createSupervisorAlert(alert);

    expect(duplicateAlert).toHaveLength(0);

    const alerts = await getSupervisorAlerts(testProject.id);

    expect(alerts).toHaveLength(1);
    expect(alerts[0].status).toBe("Acknowledged");
  });
});
