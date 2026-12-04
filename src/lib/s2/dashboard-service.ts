import "server-only";
import { getDemoSupervisorId } from "@/lib/s2/demo-supervisor";
import { getSupervisorTeams } from "@/lib/s2/team-repository";
import { getTeamActivity } from "@/lib/s2/activity-repository";
import { getAlertRules } from "@/lib/s2/alert-repository";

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

  const teamActivities = await Promise.all(
    teams.map(async (team) => ({
      teamId: team.teamId,
      activity: await getTeamActivity(team.projectId, team.teamId, 7),
    }))
  );
  const projectRules = await Promise.all(
    projects.map(async (project) => {
      const rules = await getAlertRules(project.projectId);

      return {
        projectId: project.projectId,
        rule: rules.find((rule) => rule.metric === "commits") ?? null,
      };
    })
  );

  return {
    projects,
    teams,
    teamActivities,
    projectRules,
    
  };
}