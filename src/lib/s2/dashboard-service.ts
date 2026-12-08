import "server-only";
import { requireDemoSupervisorAccess } from "@/lib/s2/demo-supervisor";
import { getSupervisorTeams } from "@/lib/s2/team-repository";
import { getTeamActivity } from "@/lib/s2/activity-repository";
import { getAlertRules, getSupervisorAlerts } from "@/lib/s2/alert-repository";
import { getTeamStudents } from "@/lib/s2/team-repository";
import type { SupervisorAlert } from "@/lib/s2/alert-types";

export async function getSupervisorDashboardData(supervisorId: string) {
  requireDemoSupervisorAccess();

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

  const projectRules = await Promise.all(
    projects.map(async (project) => {
      const rules = await getAlertRules(project.projectId);

      if (rules.length > 1) {
        throw new Error("Expected one alert rule for this project");
      }

      return {
        projectId: project.projectId,
        rule: rules[0] ?? null,
      };
    })
  );

  const teamActivities = await Promise.all(
    teams.map(async (team) => {
      const rule = projectRules.find(
        (project) => project.projectId === team.projectId
      )?.rule;

      return {
        teamId: team.teamId,
        activity: await getTeamActivity(
          team.projectId,
          team.teamId,
          rule?.timeWindowDays ?? 7
        ),
      };
    })
  );
  const teamAlerts = await Promise.all(teams.map(async(team)=>{
    const students = await getTeamStudents(team.teamId);
    const alerts = await getSupervisorAlerts(team.projectId);
    return alerts.flatMap<SupervisorAlert>((alert)=>{
      const student = students.find((student) => student.studentId === alert.studentId);
      if(!student){
        return [];
      }
      if (alert.severity !== "Red" && alert.severity !== "Amber") {
        return [];
      }

      if (
        alert.status !== "Active" &&
        alert.status !== "Acknowledged" &&
        alert.status !== "Resolved"
      ) {
        return [];
      }
      return[{
        id:alert.id,
        studentId: alert.studentId,
        studentName: student.studentName,
        projectId: alert.projectId,
        severity: alert.severity,
        status: alert.status,
        triggerCondition: alert.triggerCondition,
        recordedActivity: alert.recordedActivity,
        threshold: alert.threshold,
        createdAt: alert.createdAt.toISOString(),

      }];
    });
  }));
  const notifications =Array.from(new Map(teamAlerts.flat().map((alert)=>[alert.id,alert])).values());

  return {
    projects,
    teams,
    teamActivities,
    projectRules,
    notifications,
    
  };
}