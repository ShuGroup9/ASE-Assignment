"use client";

import { useState } from "react";
import { getAlertLevel} from "@/lib/s2/alert-service";

import AlertRuleConfiguration from "@/components/s2/AlertRuleConfiguration";
import SupervisorNotifications from "@/components/s2/SupervisorNotifications";
import type { SupervisorAlert, ActivityMetric, ActivityTimeWindow } from "@/lib/s2/alert-types";
import styles from "@/components/s2/ActivityDashboard.module.css";
import {saveAlertConfiguration,evaluateActivity,acknowledgeAlert} from "@/lib/s2/alert-actions";
import ActivityChart from "@/components/ActivityChart";

interface ActivityDashboardProps {
  notifications: SupervisorAlert[];
  projects: {
    projectId: number;
    projectName: string;
  }[];
  teams: {
    teamId: number;
    teamName: string;
    projectId: number;
  }[];
  teamActivities: {
    teamId: number;
    activity: {
      studentId: string;
      studentName: string;
      projectId: number;
      commits: number;
      pullRequests: number;
      trelloCards: number;
    }[];
  }[];
  projectRules: {
    projectId: number;
    rule: {
      redThreshold: number;
      greenThreshold: number;
      metric: string;
      timeWindowDays: number;
    } | null;
  }[];
}

export default function ActivityDashboard({
  projects,
  teams,
  teamActivities,
  projectRules,
  notifications,
}: ActivityDashboardProps) {
  const [showConfig, setShowConfig] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(
    projects[0]?.projectId ?? null
  );
  const [selectedTeamId, setSelectedTeamId] = useState<number | null>(null);
  const selectedRule = projectRules.find(
    (project) => project.projectId === selectedProjectId
  )?.rule;

const redThreshold = selectedRule?.redThreshold ?? 10;
const greenThreshold = selectedRule?.greenThreshold ?? 20;
const metric: ActivityMetric =
  selectedRule?.metric === "pullRequests" ||
  selectedRule?.metric === "trelloCards"
    ? selectedRule.metric
    : "commits";

const timeWindowDays: ActivityTimeWindow =
  selectedRule?.timeWindowDays === 14 ||
  selectedRule?.timeWindowDays === 30
    ? selectedRule.timeWindowDays
    : 7;
  const availableTeams = teams.filter(
    (team) => team.projectId === selectedProjectId
  );
  const [saveError, setSaveError] = useState("");
  const selectedActivity = teamActivities.find(
    (team) => team.teamId === selectedTeamId
  )?.activity ?? [];
  return (
    <main className="container mt-5 text-center">
      <div className="d-flex flex-column flex-lg-row justify-content-between align-items-lg-center gap-3 mb-3">
        <h1>Student Activity</h1>
        <div className="d-flex flex-wrap gap-2 align-items-center justify-content-center justify-content-xl-start">
          <button
            className="btn btn-outline-primary activity-button"
            disabled={selectedTeamId === null}
            onClick={async () => {
              if (selectedProjectId === null || selectedTeamId === null) {
                return;
              }

              setShowConfig(false);

              try {
                setSaveError("");

                await evaluateActivity(
                  selectedProjectId,
                  selectedTeamId
                );
              } catch {
                setSaveError("Unable to evaluate student activity.");
              }
            }}>Evaluate Activity</button>

          <SupervisorNotifications
            alerts={notifications}
            onOpen={()=>setShowConfig(false)}
            onAcknowledge={async (id)=>{
              const alert = notifications.find((alert)=>alert.id === id);

              if (!alert) {
                return;
              }

              try {
                setSaveError("");

                await acknowledgeAlert(id, alert.projectId);
              } catch {
                setSaveError("Unable to acknowledge notification.");
              }
            }}
          />

          <div className="position-relative">
            <button className="btn btn-outline-secondary activity-button" onClick={()=>setShowConfig(!showConfig)} aria-expanded={showConfig}>Configure Alerts</button>

            {showConfig &&(
              <AlertRuleConfiguration
                key={selectedProjectId}
                redThreshold={redThreshold}
                greenThreshold={greenThreshold}
                metric={metric}
                timeWindowDays={timeWindowDays}
                onSave={async (red, green, metric, timeWindowDays)=>{
                  if (selectedProjectId === null) {
                    return;
                  }

                  try {
                    setSaveError("");

                    await saveAlertConfiguration(
                      selectedProjectId,
                      red,
                      green,
                      metric,
                      timeWindowDays
                    );

                  if (selectedTeamId !== null) {
                    await evaluateActivity(selectedProjectId, selectedTeamId);
                  }
                    setShowConfig(false);
                  } catch {
                    setSaveError("Unable to save alert configuration.");
                  }
                }}
                onCancel={()=>setShowConfig(false)}
              />
            )}
          </div>
        </div>
      </div>
      {saveError && (
        <p role="alert" className="text-danger">{saveError}</p>
      )}
      <div className={styles.selectors}>
        <div className={styles.selector}>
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
            <option value="">Select a project</option>

            {projects.map((project) => (
              <option key={project.projectId} value={project.projectId}>
                {project.projectName}
              </option>
            ))}
          </select>
        </div>

        <div className={styles.selector}>
          <label htmlFor="teamSelect" className="form-label">
            Team
          </label>

          <select
            id="teamSelect"
            className="form-select"
            value={selectedTeamId ?? ""}
            disabled={selectedProjectId === null || availableTeams.length === 0}
            onChange={(e) => {
              setSelectedTeamId(
                e.target.value ? Number(e.target.value) : null
              );
            }}
          >
            <option value="">
              {selectedProjectId === null
                ? "Select a project first"
                : availableTeams.length === 0
                ? "No teams available"
                : "Select a team"}
            </option>

            {availableTeams.map((team) => (
              <option key={team.teamId} value={team.teamId}>
                {team.teamName}
              </option>
            ))}
          </select>
        </div>
      </div>

      <p>View recorded student activity over the last {timeWindowDays} days.</p>
      {selectedTeamId !== null && selectedActivity.length > 0 && (
        <ActivityChart
          title="Team Activity Overview"
          timeWindowDays={timeWindowDays}
          data={selectedActivity.map((student) => ({
            label: student.studentName,
            commits: student.commits,
            pullRequests: student.pullRequests,
            trelloCards: student.trelloCards,
          }))}
        />
      )}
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
      {selectedActivity.map((student) => {
        const level = getAlertLevel(
          student[metric],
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