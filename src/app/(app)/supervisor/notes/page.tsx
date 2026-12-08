import type { Metadata } from "next";
import SupervisorNotes, { type ReviewNote } from "@/components/s4/supervisor-notes";
import { requirePageSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Supervisor Notes" };

const sampleNotes: ReviewNote[] = [
  {
    id: "database-research",
    studentName: "Student 1",
    title: "Database research",
    description: "Compared indexing approaches and shared my findings with the team before we update the database.",
    submittedAt: "2026-08-12T19:14:00Z",
    responses: [],
  },
  {
    id: "team-meeting",
    studentName: "Student 2",
    title: "Team meeting",
    description: "Recorded decisions from the planning meeting and agreed who would update the project documentation.",
    submittedAt: "2026-08-05T16:53:00Z",
    responses: ["Thanks for keeping the team’s decisions in one place."],
  },
  {
    id: "offline-testing",
    studentName: "Student 3",
    title: "Offline testing",
    description: "Checked the submission flow on a small screen and logged the issues for the team.",
    submittedAt: "2026-07-10T10:28:00Z",
    responses: [],
  },
];

export default async function Page() {
  await requirePageSession();
  return <SupervisorNotes initialNotes={sampleNotes} />;
}
