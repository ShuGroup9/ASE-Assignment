/**
 * ENGAGEMENT database; the main project data.
 */

/** team_member: added by S1 for AccessPolicy (read-only from S1). Owner of the table: S2. */

import { check, integer, jsonb, pgTable, serial, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import type { Comment } from "@/components/s4/types";

export const exampleItem = pgTable("example_item", {
  id: serial("id").primaryKey(),
  title: text("title").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const project = pgTable("project", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
export const team = pgTable("team", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => project.id),
  name: text("name").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const teamMember = pgTable("team_member", {
  id: serial("id").primaryKey(),
  teamId: integer("team_id").notNull().references(() => team.id, { onDelete: "cascade" }),
  userId: uuid("user_id").notNull(),
});
export const teamDiscussion = pgTable("team_discussion", {
  teamId: integer("team_id").primaryKey().references(() => team.id, { onDelete: "cascade" }),
  comments: jsonb("comments").$type<Comment[]>().notNull().default([]),
});
export const alertRule = pgTable("alert_rule", {
  id: serial("id").primaryKey(),
  projectId: integer("project_id").notNull().references(() => project.id),
  metric: text("metric").notNull().default("commits"),
  redThreshold: integer("red_threshold").notNull().default(10),
  greenThreshold: integer("green_threshold").notNull().default(20),
  timeWindowDays: integer("time_window_days").notNull().default(7),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("alert_rule_red_valid", sql`${t.redThreshold} >= 0`),
  check("alert_rule_green_valid", sql`${t.greenThreshold} > ${t.redThreshold}`),
  check("alert_rule_window_valid", sql`${t.timeWindowDays} > 0`),
  unique("alert_rule_project_metric_unique").on(t.projectId, t.metric),
]);
export const supervisorAlert = pgTable("supervisor_alert", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id").notNull(),
  projectId: integer("project_id").notNull().references(() => project.id),
  ruleId: integer("rule_id").notNull().references(() => alertRule.id),
  severity: text("severity").notNull(),
  status: text("status").notNull().default("Active"),
  triggerCondition: text("trigger_condition").notNull(),
  recordedActivity: integer("recorded_activity").notNull(),
  threshold: integer("threshold").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  acknowledgedAt: timestamp("acknowledged_at", { withTimezone: true }),
}, (t) => [
  check("supervisor_alert_severity_valid", sql`${t.severity} IN ('Red', 'Amber')`),
  check("supervisor_alert_status_valid", sql`${t.status} IN ('Active', 'Acknowledged', 'Resolved')`),
  check("supervisor_alert_activity_valid", sql`${t.recordedActivity} >= 0`),
  check("supervisor_alert_threshold_valid", sql`${t.threshold} >= 0`),
  uniqueIndex("supervisor_alert_unresolved_unique")
    .on(t.studentId, t.projectId, t.ruleId, t.severity)
    .where(sql`${t.status} IN ('Active', 'Acknowledged')`),
]);
export const demoActivity = pgTable("demo_activity", {
  id: serial("id").primaryKey(),
  studentId: uuid("student_id").notNull(),
  projectId: integer("project_id").notNull().references(() => project.id),
  commits: integer("commits").notNull().default(0),
  pullRequests: integer("pull_requests").notNull().default(0),
  trelloCards: integer("trello_cards").notNull().default(0),
  timeWindowDays: integer("time_window_days").notNull().default(7),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("demo_activity_commits_valid", sql`${t.commits} >= 0`),
  check("demo_activity_pull_requests_valid", sql`${t.pullRequests} >= 0`),
  check("demo_activity_trello_cards_valid", sql`${t.trelloCards} >= 0`),
  check("demo_activity_window_valid", sql`${t.timeWindowDays} > 0`),
  unique("demo_activity_student_project_window_unique")
    .on(t.studentId, t.projectId, t.timeWindowDays),
]);