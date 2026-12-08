import ActivityDashboard from "@/components/s2/ActivityDashboard";
import { requirePageSession } from "@/lib/auth/session";
import { getSupervisorDashboardData } from "@/lib/s2/dashboard-service";
import { forbidden } from "next/navigation";

export default async function ActivityPage() {
  const { userId, displayName, role } = await requirePageSession();
  if (role !== "supervisor") forbidden();
  const { projects, teams, teamActivities, projectRules, notifications } = await getSupervisorDashboardData(userId);

  return (
    <ActivityDashboard
      viewer={{ id: userId, displayName, role }}
      projects={projects}
      teams={teams}
      teamActivities={teamActivities}
      projectRules={projectRules}
      notifications={notifications}
    />
  );
}
