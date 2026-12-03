import ActivityDashboard from "@/components/s2/ActivityDashboard";
import { getSupervisorDashboardData } from "@/lib/s2/dashboard-service";

export default async function ActivityPage() {
  const { projects, teams, teamActivities } = await getSupervisorDashboardData();

  return (
    <ActivityDashboard
      projects={projects}
      teams={teams}
      teamActivities={teamActivities}
    />
  );
}