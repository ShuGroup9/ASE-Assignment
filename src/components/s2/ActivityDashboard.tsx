"use client";

import { useId, useState } from "react";
import { getAlertLevel} from "@/lib/s2/alert-service";

import AlertRuleConfiguration from "@/components/s2/AlertRuleConfiguration";
import SupervisorNotifications from "@/components/s2/SupervisorNotifications";
import TeamDiscussion from "@/app/(app)/supervisor/activity/TeamDiscussion";
import type { CommentUser } from "@/components/s4/types";
import type { SupervisorAlert, ActivityMetric, ActivityTimeWindow } from "@/lib/s2/alert-types";
import styles from "@/components/s2/ActivityDashboard.module.css";
import {saveAlertConfiguration,evaluateActivity,acknowledgeAlert} from "@/lib/s2/alert-actions";
import ActivityChart from "@/components/ActivityChart";

const tabs = [
  { id: "activity", label: "Activity" },
  { id: "notes", label: "Notes and comments" },
] as const;

interface ActivityDashboardProps {
  viewer: CommentUser;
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
      githubAvailable: boolean;
      trelloAvailable: boolean;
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
  viewer,
}: ActivityDashboardProps) {
  const tabId = useId();
  const [activeTab, setActiveTab] = useState<(typeof tabs)[number]["id"]>("activity");
  const [openedNotes, setOpenedNotes] = useState(false);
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
  const selectedTeam = availableTeams.find((team) => team.teamId === selectedTeamId);
  const [saveError, setSaveError] = useState("");
  const selectedActivity = teamActivities.find(
    (team) => team.teamId === selectedTeamId
  )?.activity ?? [];

  function selectTab(tab: (typeof tabs)[number]["id"]) {
    setActiveTab(tab);
    if (tab === "notes") setOpenedNotes(true);
  }

  function resetTabs() {
    setActiveTab("activity");
    setOpenedNotes(false);
  }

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
              resetTabs();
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
              if (!e.target.value) resetTabs();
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

      {selectedTeam && (
        <div
          className="nav nav-tabs mb-4"
          role="tablist"
          aria-label="Team activity views"
          onKeyDown={(event) => {
            const current = tabs.findIndex(({ id }) => id === activeTab);
            const last = tabs.length - 1;
            let next: number;
            switch (event.key) {
              case "ArrowLeft": next = current === 0 ? last : current - 1; break;
              case "ArrowRight": next = current === last ? 0 : current + 1; break;
              case "Home": next = 0; break;
              case "End": next = last; break;
              default: return;
            }
            event.preventDefault();
            selectTab(tabs[next].id);
            event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
          }}
        >
          {tabs.map(({ id, label }) => (
            <button
              key={id}
              type="button"
              id={tabId + "-" + id + "-tab"}
              className={"nav-link" + (id === activeTab ? " active" : "")}
              role="tab"
              aria-selected={id === activeTab}
              aria-controls={tabId + "-" + id + "-panel"}
              tabIndex={id === activeTab ? 0 : -1}
              onClick={() => selectTab(id)}
            >
              {label}
            </button>
          ))}
        </div>
      )}

      <div
        id={tabId + "-activity-panel"}
        role={selectedTeam ? "tabpanel" : undefined}
        aria-labelledby={selectedTeam ? tabId + "-activity-tab" : undefined}
        hidden={activeTab !== "activity"}
      >
      <p>View recorded student activity over the last {timeWindowDays} days.</p>
      {selectedTeamId !== null && selectedActivity.length > 0 && (
        <ActivityChart
          title="Team Activity Overview"
          timeWindowDays={timeWindowDays}
          data={selectedActivity.map((student) => ({
            label: student.studentName,
            commits: student.githubAvailable
              ? student.commits
              : null,
            pullRequests: student.githubAvailable
              ? student.pullRequests
              : null,
            trelloCards: student.trelloAvailable
              ? student.trelloCards
              : null,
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
        const available =
          metric === "trelloCards"
            ? student.trelloAvailable
            : student.githubAvailable;

        const level = available
          ? getAlertLevel(
              student[metric],
              redThreshold,
              greenThreshold
            )
          : "Unavailable";

        return (
          <tr key={student.studentId}>
            <th scope="row">{student.studentName}</th>
            <td>{student.githubAvailable ? student.commits : "—"}</td>
            <td>{student.githubAvailable ? student.pullRequests : "—"}</td>
            <td>{student.trelloAvailable ? student.trelloCards : "—"}</td>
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
      </div>
      {selectedTeam && (
        <div
          id={tabId + "-notes-panel"}
          role="tabpanel"
          aria-labelledby={tabId + "-notes-tab"}
          hidden={activeTab !== "notes"}
          className={styles.discussion}
        >
          {openedNotes && (
            <TeamDiscussion
              key={selectedTeam.teamId}
              projectId={selectedTeam.projectId}
              teamId={selectedTeam.teamId}
              viewer={viewer}
            />
          )}
        </div>
      )}
    </main>
  );
}
