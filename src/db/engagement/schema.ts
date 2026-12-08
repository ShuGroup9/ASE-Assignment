/**
 * ENGAGEMENT database; the main project data.
 */

/** team_member: added by S1 for AccessPolicy (read-only from S1). Owner of the table: S2. */

import { check, index, integer, jsonb, pgTable, serial, text, timestamp, unique, uniqueIndex, uuid } from "drizzle-orm/pg-core";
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

/*
 * S3: tool connections (GitHub / Trello), sync history and the common activity format.
 * Tokens are NOT here: they live encrypted in auth_db.oauth_token (see src/lib/auth/token-vault.ts).
 * user_id / student_id are logical references to auth_db.app_user (no FK across databases).
 */

export const TOOL_PROVIDERS = ["github", "trello"] as const;
export type ToolProvider = (typeof TOOL_PROVIDERS)[number];

export const CONNECTION_STATUSES = ["connected", "error", "disconnected"] as const;
export type ConnectionStatus = (typeof CONNECTION_STATUSES)[number];

export const SYNC_TRIGGERS = ["initial", "manual", "scheduled"] as const;
export type SyncTrigger = (typeof SYNC_TRIGGERS)[number];

export const SYNC_STATUSES = ["running", "success", "failed"] as const;
export type SyncStatus = (typeof SYNC_STATUSES)[number];

export const ACTIVITY_TYPES = ["commit", "pull_request", "card_created", "card_moved", "card_comment"] as const;
export type ActivityType = (typeof ACTIVITY_TYPES)[number];

const inList = (column: unknown, values: readonly string[]) =>
  sql`${column} IN (${sql.raw(values.map((v) => `'${v}'`).join(", "))})`;

/** A student agreed to a tool's data notice (which version, and when) before connecting it. */
export const toolConsent = pgTable("tool_consent", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull(),
  provider: text("provider").notNull().$type<ToolProvider>(),
  noticeVersion: integer("notice_version").notNull(),
  consentedAt: timestamp("consented_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("tool_consent_provider_valid", inList(t.provider, TOOL_PROVIDERS)),
  unique("tool_consent_user_provider_version_unique").on(t.userId, t.provider, t.noticeVersion),
]);

/** One row per student and tool. Kept (status `disconnected`) after disconnecting, so history survives. */
export const toolConnection = pgTable("tool_connection", {
  id: serial("id").primaryKey(),
  userId: uuid("user_id").notNull(),
  teamId: integer("team_id").notNull().references(() => team.id, { onDelete: "cascade" }),
  provider: text("provider").notNull().$type<ToolProvider>(),
  /** GitHub user id / Trello member id, and the human-readable login. */
  externalAccountId: text("external_account_id"),
  externalAccountName: text("external_account_name"),
  /** The team's repository ("owner/name") or Trello board id; null until the student picks one. */
  resourceId: text("resource_id"),
  resourceName: text("resource_name"),
  status: text("status").notNull().$type<ConnectionStatus>().default("connected"),
  connectedAt: timestamp("connected_at", { withTimezone: true }).notNull().defaultNow(),
  disconnectedAt: timestamp("disconnected_at", { withTimezone: true }),
  lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
  lastSyncStatus: text("last_sync_status").$type<Exclude<SyncStatus, "running">>(),
  lastSyncError: text("last_sync_error"),
}, (t) => [
  check("tool_connection_provider_valid", inList(t.provider, TOOL_PROVIDERS)),
  check("tool_connection_status_valid", inList(t.status, CONNECTION_STATUSES)),
  unique("tool_connection_user_provider_unique").on(t.userId, t.provider),
]);

/** Every sync attempt, for the activity history and "last synchronised" status. */
export const syncRun = pgTable("sync_run", {
  id: serial("id").primaryKey(),
  connectionId: integer("connection_id").notNull().references(() => toolConnection.id, { onDelete: "cascade" }),
  trigger: text("trigger").notNull().$type<SyncTrigger>(),
  status: text("status").notNull().$type<SyncStatus>().default("running"),
  startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  itemsFetched: integer("items_fetched").notNull().default(0),
  itemsAdded: integer("items_added").notNull().default(0),
  error: text("error"),
}, (t) => [
  check("sync_run_trigger_valid", inList(t.trigger, SYNC_TRIGGERS)),
  check("sync_run_status_valid", inList(t.status, SYNC_STATUSES)),
  index("sync_run_connection_started_idx").on(t.connectionId, t.startedAt),
]);

/** Activity from every tool in one common format, labelled by source. Read by S2 (alerts) and S4 (evidence). */
export const activityEvent = pgTable("activity_event", {
  id: uuid("id").primaryKey().defaultRandom(),
  studentId: uuid("student_id").notNull(),
  teamId: integer("team_id").notNull().references(() => team.id, { onDelete: "cascade" }),
  projectId: integer("project_id").notNull().references(() => project.id),
  source: text("source").notNull().$type<ToolProvider>(),
  type: text("type").notNull().$type<ActivityType>(),
  /** The tool's own id (commit SHA, PR id, Trello action id); re-syncing never duplicates. */
  externalId: text("external_id").notNull(),
  title: text("title").notNull(),
  url: text("url"),
  occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
  metadata: jsonb("metadata").$type<Record<string, string | number | boolean | null>>().notNull().default({}),
  syncedAt: timestamp("synced_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  check("activity_event_source_valid", inList(t.source, TOOL_PROVIDERS)),
  check("activity_event_type_valid", inList(t.type, ACTIVITY_TYPES)),
  unique("activity_event_student_source_external_unique").on(t.studentId, t.source, t.externalId),
  index("activity_event_student_occurred_idx").on(t.studentId, t.occurredAt),
  index("activity_event_team_occurred_idx").on(t.teamId, t.occurredAt),
]);
