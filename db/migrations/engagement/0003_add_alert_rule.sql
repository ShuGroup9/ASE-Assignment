CREATE TABLE "alert_rule" (
	"id" serial PRIMARY KEY NOT NULL,
	"project_id" integer NOT NULL,
	"metric" text DEFAULT 'commits' NOT NULL,
	"red_threshold" integer DEFAULT 10 NOT NULL,
	"green_threshold" integer DEFAULT 20 NOT NULL,
	"time_window_days" integer DEFAULT 7 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alert_rule_project_metric_unique" UNIQUE("project_id","metric"),
	CONSTRAINT "alert_rule_red_valid" CHECK ("alert_rule"."red_threshold" >= 0),
	CONSTRAINT "alert_rule_green_valid" CHECK ("alert_rule"."green_threshold" > "alert_rule"."red_threshold"),
	CONSTRAINT "alert_rule_window_valid" CHECK ("alert_rule"."time_window_days" > 0)
);
--> statement-breakpoint
ALTER TABLE "alert_rule" ADD CONSTRAINT "alert_rule_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;