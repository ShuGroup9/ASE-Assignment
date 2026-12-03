CREATE TABLE "demo_activity" (
	"id" serial PRIMARY KEY NOT NULL,
	"student_id" uuid NOT NULL,
	"project_id" integer NOT NULL,
	"commits" integer DEFAULT 0 NOT NULL,
	"pull_requests" integer DEFAULT 0 NOT NULL,
	"trello_cards" integer DEFAULT 0 NOT NULL,
	"time_window_days" integer DEFAULT 7 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "demo_activity_student_project_window_unique" UNIQUE("student_id","project_id","time_window_days"),
	CONSTRAINT "demo_activity_commits_valid" CHECK ("demo_activity"."commits" >= 0),
	CONSTRAINT "demo_activity_pull_requests_valid" CHECK ("demo_activity"."pull_requests" >= 0),
	CONSTRAINT "demo_activity_trello_cards_valid" CHECK ("demo_activity"."trello_cards" >= 0),
	CONSTRAINT "demo_activity_window_valid" CHECK ("demo_activity"."time_window_days" > 0)
);
--> statement-breakpoint
ALTER TABLE "demo_activity" ADD CONSTRAINT "demo_activity_project_id_project_id_fk" FOREIGN KEY ("project_id") REFERENCES "public"."project"("id") ON DELETE no action ON UPDATE no action;