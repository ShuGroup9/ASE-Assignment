CREATE TABLE "supervisor_alert" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"student_id" uuid NOT NULL,
	"project_id" integer NOT NULL,
	"rule_id" integer NOT NULL,
	"severity" text NOT NULL,
	"status" text DEFAULT 'Active' NOT NULL,
	"trigger_condition" text NOT NULL,
	"recorded_activity" integer NOT NULL,
	"threshold" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"acknowledged_at" timestamp with time zone,
	CONSTRAINT "supervisor_alert_severity_valid" CHECK ("supervisor_alert"."severity" IN ('Red', 'Amber')),
	CONSTRAINT "supervisor_alert_status_valid" CHECK ("supervisor_alert"."status" IN ('Active', 'Acknowledged', 'Resolved')),
	CONSTRAINT "supervisor_alert_activity_valid" CHECK ("supervisor_alert"."recorded_activity" >= 0),
	CONSTRAINT "supervisor_alert_threshold_valid" CHECK ("supervisor_alert"."threshold" >= 0)
);
--> statement-breakpoint
ALTER TABLE "supervisor_alert" ADD CONSTRAINT "supervisor_alert_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "supervisor_alert" ADD CONSTRAINT "supervisor_alert_rule_id_alert_rule_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."alert_rule"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "supervisor_alert_unresolved_unique" ON "supervisor_alert" USING btree ("student_id","project_id","rule_id","severity") WHERE "supervisor_alert"."status" IN ('Active', 'Acknowledged');