import Link from "next/link";
import CommentAvatar from "@/components/s4/CommentAvatar";
import { requirePageSession } from "@/lib/auth/session";
import { listStudentTeams } from "@/lib/s4/student-teams";
import styles from "./teams.module.css";

const dateFormat = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeZone: "UTC" });
const visibleAvatars = 5;

export default async function Home() {
  const { userId, role } = await requirePageSession();
  if (role === "student") {
    const teams = await listStudentTeams(userId);

    return (
      <section className={styles.teams} aria-labelledby="teams-heading">
        <h1 className="h3 mb-3" id="teams-heading">My teams</h1>
        {teams.length === 0 ? <p className="fg-2">You haven’t been assigned to a team yet.</p> : (
          <ul className="list-unstyled card mb-0">
            {teams.map((team) => (
              <li key={team.id} className={styles.team}>
                <div className={styles.identity}>
                  <p className="fg-2 small mb-1">{team.projectName}</p>
                  <h2 className="h5 mb-0">
                    <Link href={"/student/teams/" + team.id}>{team.name}</Link>
                  </h2>
                </div>
                <div className={styles.summary}>
                  {team.members.length > 0 && (
                    <ul className={styles.avatars} aria-label="Team members">
                      {team.members.slice(0, visibleAvatars).map((member) => (
                        <li key={member.id} title={member.displayName}>
                          <CommentAvatar user={member} />
                          <span className="visually-hidden">{member.displayName}</span>
                        </li>
                      ))}
                      {team.members.length > visibleAvatars && (
                        <li className="small fg-2">
                          <span aria-hidden="true">+{team.members.length - visibleAvatars}</span>
                          <span className="visually-hidden">{team.members.length - visibleAvatars} more members</span>
                        </li>
                      )}
                    </ul>
                  )}
                  <p className="small fg-2 mb-0">
                    {team.lastCommentAt ? (
                      <>Discussion updated <time dateTime={team.lastCommentAt}>{dateFormat.format(new Date(team.lastCommentAt))}</time></>
                    ) : "No comments yet"}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    );
  }

  // Supervisor or other
  return (
    <>
      <div className="card">
        <div className="card-body">
          <p className="mb-0">This page is only for supervisors.</p>
        </div>
      </div>
    </>
  );
}
