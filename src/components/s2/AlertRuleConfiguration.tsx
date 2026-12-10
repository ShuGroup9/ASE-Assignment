"use client";

import { useState } from "react";
import styles from "@/components/s2/AlertRuleConfiguration.module.css";
import type { ActivityMetric, ActivityTimeWindow } from "@/lib/s2/alert-types";
type AlertRuleConfigurationProps = {
  redThreshold: number;
  greenThreshold: number;
  metric: ActivityMetric;
  timeWindowDays: ActivityTimeWindow;
  onSave: (
    red: number,
    green: number,
    metric: ActivityMetric,
    timeWindowDays: ActivityTimeWindow
  ) => void;
  onCancel: () => void;
};

export default function AlertRuleConfiguration({
  redThreshold,
  greenThreshold,
  metric,
  timeWindowDays,
  onSave,
  onCancel,
}: AlertRuleConfigurationProps) {
  const [red, setRed] = useState(String(redThreshold));
  const [green, setGreen] = useState(String(greenThreshold));
  const [selectedMetric, setSelectedMetric] = useState<ActivityMetric>(metric);
  const [selectedTimeWindow, setSelectedTimeWindow] = useState<ActivityTimeWindow>(timeWindowDays);

  const metricLabels = {
    commits: "commits",
    pullRequests: "pull requests",
    trelloCards: "Trello cards",
  };

  const metricLabel = metricLabels[selectedMetric];

  const isValid =
    red.trim() !== "" &&
    green.trim() !== "" &&
    Number.isInteger(Number(red)) &&
    Number.isInteger(Number(green)) &&
    Number(red) >= 0 &&
    Number(green) > Number(red);

  return (
  <div className={`card shadow ${styles.configPanel}`}>
    <div className ="card-body p-3">
      <h6 className="text-secondary ">Alert Condition</h6>
      <p className ="text-secondary small mb-3">Define when the alerts should be triggered based on student activity</p>
      <div className ={styles.configRow}>
        <label htmlFor="redThreshold" className ="form-label mb-0">Red Threshold</label>
        <input id="redThreshold" type="number"className="form-control form-control-sm" min="0" step="1" value={red} onChange={(e)=>setRed(e.target.value)}/>
      </div>
      <div className ={styles.configRow}>
        <label htmlFor="greenThreshold" className="form-label mb-0">Green Threshold</label>
        <input id="greenThreshold" type="number " className="form-control form-control sm" min="1" step="1" value={green} onChange={(e)=>setGreen(e.target.value)}/>
      </div>
     <div className={styles.configRow}>
      <label htmlFor="activityMetric" className="form-label mb-0">Activity Metric</label>
      <select
        id="activityMetric"
        className="form-select form-select-sm"
        value={selectedMetric}
        onChange={(e)=>setSelectedMetric(e.target.value as ActivityMetric)}>
        <option value="commits">Commits</option>
        <option value="pullRequests">Pull Requests</option>
        <option value="trelloCards">Trello Cards</option>
      </select>
    </div>
      <div className={styles.configRow}>
        <label htmlFor="timeWindow" className="form-label mb-0">Time Window</label>
        <select
          id="timeWindow"
          className="form-select form-select-sm"
          value={selectedTimeWindow}
          onChange={(e)=>setSelectedTimeWindow(Number(e.target.value) as ActivityTimeWindow)}>
          <option value={7}>7 days</option>
          <option value={14}>14 days</option>
          <option value={30}>30 days</option>
        </select>
      </div>
      <h6 className="text-secondary small mt-3">Rule Preview</h6>
      <div className={styles.rulePreview}>
        <strong>Trigger Conditions</strong>

        <p className="small mb-2">
          Over the last {selectedTimeWindow} days
        </p>

        <p className="text-danger mt-2 mb-1">
          Red: Fewer than {red} {metricLabel}
        </p>

        <p className="text-body mb-1">
          Amber: At least {red} but fewer than {green} {metricLabel}
        </p>

        <p className="text-success mb-0">
          Green: {green} {metricLabel} or more
        </p>
      </div>
      {!isValid &&(
        <p className ="text-danger small mt-2 mb-0" role="alert">
          Enter valid whole numbers, the green threshold must be higher than the red one
        </p>
      )}
      <hr className ="my-3"/>
      <div className="d-flex justify-content-end gap-2">
        <button type="button" className ="btn btn-danger btn-sm" onClick ={onCancel}>Cancel</button>
        <button
          type="button"
          className="btn btn-success btn-sm"
          disabled={!isValid}
          onClick={()=>onSave(Number(red),Number(green),selectedMetric,selectedTimeWindow)}>
          Save Rule
        </button>
      </div>
      
    </div>
   </div>
  );
}