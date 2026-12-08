import ActivityDashboard from "@/components/s2/ActivityDashboard";
import { getSupervisorDashboardData } from "@/lib/s2/dashboard-service";

export default async function ActivityPage() {
  const { projects, teams, teamActivities,projectRules,notifications,} = await getSupervisorDashboardData();

  return (
    <ActivityDashboard
      projects={projects}
      teams={teams}
      teamActivities={teamActivities}
      projectRules={projectRules}
      notifications={notifications}
    />
  );
}