/**
 * @file src/app/(app)/supervisor/students/page.tsx
 * @description /supervisor/students; the students in the supervisor's teams, with tool status and a link to
 *              each student's evidence.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import type { Metadata } from "next";
import Link from "next/link";
import { TOOL_PROVIDERS } from "@/db/engagement/schema";
import { requirePageSession } from "@/lib/auth/session";
import { getConnectionsFor } from "@/lib/s3/connections";
import { SOURCE_LABELS } from "@/lib/s3/providers";
import { getSupervisorTeams, getTeamStudents } from "@/lib/s2/team-repository";

export const metadata: Metadata = { title: "Student evidence" };

export default async function SupervisorStudentsPage() {
  const { userId } = await requirePageSession();
  const teams = await getSupervisorTeams(userId);
  const withStudents = await Promise.all(teams.map(async (t) => ({ ...t, students: await getTeamStudents(t.teamId) })));
  const connections = await getConnectionsFor(withStudents.flatMap((t) => t.students.map((s) => s.studentId)));

  return (
    <>
      <h1 className="mb-4">Student evidence</h1>
      {withStudents.length === 0 && <p>You aren&apos;t assigned to any teams yet.</p>}
      {withStudents.map((t) => (
        <section key={t.teamId} className="mb-4" aria-labelledby={`team-${t.teamId}`}>
          <h2 className="h5" id={`team-${t.teamId}`}>
            {t.teamName} <span className="fs-sm text-secondary">({t.projectName})</span>
          </h2>
          {t.students.length === 0 ? (
            <p>No students in this team.</p>
          ) : (
            <div className="table-responsive table-card">
              <table className="table md:table-stacked align-middle">
                <thead>
                  <tr>
                    <th scope="col">Student</th>
                    {TOOL_PROVIDERS.map((p) => (
                      <th scope="col" key={p}>{SOURCE_LABELS[p]}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {t.students.map((s) => (
                    <tr key={s.studentId}>
                      <td data-cell="Student">
                        <Link href={`/supervisor/students/${s.studentId}`}>{s.studentName}</Link>
                      </td>
                      {TOOL_PROVIDERS.map((p) => {
                        const c = connections.find((x) => x.userId === s.studentId && x.provider === p);
                        const text = !c || c.status === "disconnected" ? "Not connected" : c.status === "error" ? "Needs reconnecting" : "Connected";
                        return (
                          <td key={p} data-cell={SOURCE_LABELS[p]}>{text}</td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ))}
    </>
  );
}
