CREATE TABLE "activity_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"team_id" integer NOT NULL,
	"project_id" integer NOT NULL,
	"source" text NOT NULL,
	"type" text NOT NULL,
	"external_id" text NOT NULL,
	"title" text NOT NULL,
	"url" text,
	"occurred_at" timestamp with time zone NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"synced_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "activity_event_student_source_external_unique" UNIQUE("student_id","source","external_id"),
	CONSTRAINT "activity_event_source_valid" CHECK ("activity_event"."source" IN ('github', 'trello')),
	CONSTRAINT "activity_event_type_valid" CHECK ("activity_event"."type" IN ('commit', 'pull_request', 'card_created', 'card_moved', 'card_comment'))
);
--> statement-breakpoint
CREATE TABLE "sync_run" (
	"id" serial PRIMARY KEY NOT NULL,
	"connection_id" integer NOT NULL,
	"trigger" text NOT NULL,
	"status" text DEFAULT 'running' NOT NULL,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"items_fetched" integer DEFAULT 0 NOT NULL,
	"items_added" integer DEFAULT 0 NOT NULL,
	"error" text,
	CONSTRAINT "sync_run_trigger_valid" CHECK ("sync_run"."trigger" IN ('initial', 'manual', 'scheduled')),
	CONSTRAINT "sync_run_status_valid" CHECK ("sync_run"."status" IN ('running', 'success', 'failed'))
);
--> statement-breakpoint
CREATE TABLE "tool_connection" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"team_id" integer NOT NULL,
	"provider" text NOT NULL,
	"external_account_id" text,
	"external_account_name" text,
	"resource_id" text,
	"resource_name" text,
	"status" text DEFAULT 'connected' NOT NULL,
	"connected_at" timestamp with time zone DEFAULT now() NOT NULL,
	"disconnected_at" timestamp with time zone,
	"last_synced_at" timestamp with time zone,
	"last_sync_status" text,
	"last_sync_error" text,
	CONSTRAINT "tool_connection_user_provider_unique" UNIQUE("user_id","provider"),
	CONSTRAINT "tool_connection_provider_valid" CHECK ("tool_connection"."provider" IN ('github', 'trello')),
	CONSTRAINT "tool_connection_status_valid" CHECK ("tool_connection"."status" IN ('connected', 'error', 'disconnected'))
);
--> statement-breakpoint
CREATE TABLE "tool_consent" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"provider" text NOT NULL,
	"notice_version" integer NOT NULL,
	"consented_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tool_consent_user_provider_version_unique" UNIQUE("user_id","provider","notice_version"),
	CONSTRAINT "tool_consent_provider_valid" CHECK ("tool_consent"."provider" IN ('github', 'trello'))
);
--> statement-breakpoint
ALTER TABLE "activity_event" ADD CONSTRAINT "activity_event_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "activity_event" ADD CONSTRAINT "activity_event_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_run" ADD CONSTRAINT "sync_run_connection_id_tool_connection_id_fk" FOREIGN KEY ("connection_id") REFERENCES "public"."tool_connection"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tool_connection" ADD CONSTRAINT "tool_connection_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "activity_event_student_occurred_idx" ON "activity_event" USING btree ("student_id","occurred_at");--> statement-breakpoint
CREATE INDEX "activity_event_team_occurred_idx" ON "activity_event" USING btree ("team_id","occurred_at");--> statement-breakpoint
CREATE INDEX "sync_run_connection_started_idx" ON "sync_run" USING btree ("connection_id","started_at");