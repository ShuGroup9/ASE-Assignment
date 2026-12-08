import type { Metadata } from "next";
import { forbidden } from "next/navigation";
import StudentNotes from "@/components/s4/student-notes";
import { record } from "@/lib/auth/audit";
import { requirePageSession } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Student Notes" };

export default async function Page() {
  const session = await requirePageSession();
  if (session.role !== "student") {
    await record({ action: "ACCESS", targetType: "page", targetId: "/student/notes", outcome: "denied" }, session);
    forbidden();
  }
  return <StudentNotes heading="Student Notes" />;
}
