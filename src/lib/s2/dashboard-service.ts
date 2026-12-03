import "server-only";
import { getDemoSupervisorId } from "@/lib/s2/demo-supervisor";
import { getSupervisorTeams } from "@/lib/s2/team-repository";

export async function getSupervisorDashboardData() {
  const supervisorId = getDemoSupervisorId();

  const teams = await getSupervisorTeams(supervisorId);

  const projects = Array.from(
    new Map(
      teams.map((team) => [
        team.projectId,
        {
          projectId: team.projectId,
          projectName: team.projectName,
        },
      ])
    ).values()
  );

  return {
    projects,
    teams,
  };
}