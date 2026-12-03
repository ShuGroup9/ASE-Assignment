"use client";

import { useState } from "react";
import { getAlertLevel, generateAlerts } from "@/lib/s2/alert-service";
import { mockActivity } from "@/lib/s2/mock-activity";
import AlertRuleConfiguration from "@/components/s2/AlertRuleConfiguration";
import SupervisorNotifications from "@/components/s2/SupervisorNotifications";
import type { SupervisorAlert } from "@/lib/s2/alert-types";

interface ActivityDashboardProps {
  projects: {
    projectId: number;
    projectName: string;
  }[];
  teams: {
    teamId: number;
    teamName: string;
    projectId: number;
  }[];
}
export default function ActivityDashboard({
  projects,
  teams,
}: ActivityDashboardProps) {
  const [redThreshold, setRedThreshold] = useState(10);
  const [greenThreshold, setGreenThreshold] = useState(20);
  const [showConfig, setShowConfig] = useState(false);
  const [alerts, setAlerts] = useState<SupervisorAlert[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);

  return (
    <main className="container mt-5 text-center">
      <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-center gap-3 mb-3">
        <h1>Student Activity</h1>
        <div className="d-flex flex-wrap gap-2 align-items-center justify-content-center justify-content-xl-start">
          <button
            className="btn btn-outline-primary activity-button"
            onClick={() => {
              setShowConfig(false);
              setAlerts(generateAlerts(redThreshold, greenThreshold, alerts));}}>Evaluate Activity
          </button>

          <SupervisorNotifications
            alerts={alerts}
            onOpen={()=>setShowConfig(false)}
            onAcknowledge={(id)=>{setAlerts((previous)=>previous.map((alert)=> alert.id === id && alert.status === "Active" ? {...alert, status: "Acknowledged"}: alert));}}/>

          <div className="position-relative">
            <button className="btn btn-outline-secondary activity-button" onClick={()=>setShowConfig(!showConfig)} aria-expanded={showConfig}>Configure Alerts</button>

            {showConfig &&(
              <AlertRuleConfiguration
                redThreshold={redThreshold}
                greenThreshold={greenThreshold}
                onSave={(red, green)=>{
                  setRedThreshold(red);
                  setGreenThreshold(green);
                  setAlerts(generateAlerts(red, green, alerts));
                  setShowConfig(false);
                }}
                onCancel={()=>setShowConfig(false)}
              />
            )}
          </div>
        </div>
      </div>

      <div className="row justify-content-center g-3 mb-4">
        <div className="col-12 col-md-5 text-start">
          <label htmlFor="projectSelect" className="form-label">
            Project
          </label>

          <select
            id="projectSelect"
            className="form-select"
            value={selectedProjectId ?? ""}
            onChange={(e) => {
              setSelectedProjectId(
                e.target.value ? Number(e.target.value) : null
              );
              setSelectedTeamId(null);
            }}
          >
            {projects.map((project) => (
                <option key={project.projectId} value={project.projectId}>
                    {project.projectName}
                </option>
                ))}
          </select>
        </div>

        <div className="col-12 col-md-5 text-start">
          <label htmlFor="teamSelect" className="form-label">
            Team
          </label>

          <select
            id="teamSelect"
            className="form-select"
            value={selectedTeamId ?? ""}
            disabled={selectedProjectId === null}
            onChange={(e) => {
              setSelectedTeamId(
                e.target.value ? Number(e.target.value) : null
              );
            }}
          >
            {teams.filter((team) => team.projectId === selectedProjectId).map((team) => (
                    <option key={team.teamId} value={team.teamId}>
                    {team.teamName}
                    </option>
                ))}
          </select>
        </div>
      </div>

      <p>View recorded student activity over the last 7 days.</p>

      <div
  className="table-responsive w-100"
  tabIndex={0}
  role="region"
  aria-label="Student activity table"
>
  <table
    className="table table-striped table-bordered align-middle text-nowrap"
    style={{ minWidth: "600px" }}
  >
    <thead>
      <tr>
        <th scope="col">Student</th>
        <th scope="col">Commits</th>
        <th scope="col">Pull Requests</th>
        <th scope="col">Trello Cards</th>
        <th scope="col">Activity Level</th>
      </tr>
    </thead>
    <tbody>
      {mockActivity.map((student) => {
        const level = getAlertLevel(
          student.commits,
          redThreshold,
          greenThreshold
        );

        return (
          <tr key={student.studentId}>
            <th scope="row">{student.studentName}</th>
            <td>{student.commits}</td>
            <td>{student.pullRequests}</td>
            <td>{student.trelloCards}</td>
            <td>
              <span className={`badge ${level === "Red" ? "bg-danger": level === "Amber"? "bg-warning text-dark": "bg-success"}`}>
                {level}
              </span>
            </td>
          </tr>
        );
      })}
    </tbody>
  </table>
</div>
<p className="small text-secondary d-md-none">
  Swipe horizontally to view all columns.
</p>
    </main>
  );
}