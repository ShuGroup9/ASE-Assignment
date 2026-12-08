CREATE TABLE "team_discussion" (
	"team_id" integer PRIMARY KEY NOT NULL,
	"comments" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "team_discussion" ADD CONSTRAINT "team_discussion_team_id_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."team"("id") ON DELETE cascade ON UPDATE no action;