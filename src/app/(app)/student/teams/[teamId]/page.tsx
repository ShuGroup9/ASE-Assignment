import Link from "next/link";
import { forbidden, notFound } from "next/navigation";
import ActivityChart from "@/components/ActivityChart";
import CommentThread from "@/components/s4/CommentThread";
import { requirePageSession } from "@/lib/auth/session";
import { getTeamActivity } from "@/lib/s2/activity-repository";
import { findStudentTeam } from "@/lib/s4/student-teams";
import { readTeamDiscussion } from "@/lib/s4/team-discussion";
import { saveStudentDiscussion } from "./discussion-actions";

const activityWindowDays = 7;

export default async function StudentTeamPage({ params }: { params: Promise<{ teamId: string }> }) {
  const { userId, displayName, role } = await requirePageSession();
  if (role !== "student") forbidden();
  const { teamId } = await params;
  if (!/^[1-9]\d{0,9}$/.test(teamId) || Number(teamId) > 2_147_483_647) notFound();

  const team = await findStudentTeam(userId, Number(teamId));
  if (!team) notFound();

  const viewer = { id: userId, displayName, role };
  const [comments, activity] = await Promise.all([
    readTeamDiscussion(team.projectId, team.id, viewer),
    getTeamActivity(team.projectId, team.id, activityWindowDays, { allowIncomplete: true }),
  ]);

  return (
    <div className="mx-auto" style={{ maxWidth: "60rem" }}>
      <header className="mb-4">
        <Link href="/dashboard">Back to my teams</Link>
        <p className="fg-2 mt-3 mb-1">{team.projectName}</p>
        <h1 className="h3 mb-0">{team.name}</h1>
      </header>
      {activity.length > 0 ? (
        <ActivityChart
          title="Team activity"
          timeWindowDays={activityWindowDays}
          data={activity.map(({ studentName, commits, pullRequests, trelloCards }) => ({
            label: studentName, commits, pullRequests, trelloCards,
          }))}
        />
      ) : (
        <section className="card mb-4" aria-labelledby="team-activity-heading">
          <div className="card-body">
            <h2 className="h5" id="team-activity-heading">Team activity</h2>
            <p className="fg-2 mb-0">No activity recorded in the last {activityWindowDays} days.</p>
          </div>
        </section>
      )}
      <section aria-labelledby="team-discussion-heading">
        <h2 className="h4 mb-3" id="team-discussion-heading">Notes and comments</h2>
        <CommentThread
          initialComments={comments}
          viewer={viewer}
          saveCommentAction={saveStudentDiscussion.bind(null, team.projectId, team.id)}
        />
      </section>
    </div>
  );
}
