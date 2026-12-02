"use client";

import { useState } from "react";
import styles from "@/components/s2/AlertRuleConfiguration.module.css";

type AlertRuleConfigurationProps = {
  redThreshold: number;
  greenThreshold: number;
  onSave: (red: number, green: number) => void;
  onCancel: () => void;
};

export default function AlertRuleConfiguration({
  redThreshold,
  greenThreshold,
  onSave,
  onCancel,
}: AlertRuleConfigurationProps) {
  const [red, setRed] = useState(String(redThreshold));
  const [green, setGreen] = useState(String(greenThreshold));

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
      <h6 className ="text-center mb-2">Alert Rule Configuration</h6>
      <hr className ="my-2"/>
      <h6 className="text-secondary small">Alert Condition</h6>
      <p className ="text-secondary small mb-3">Define when the alerts should be triggered based on student activity</p>
      <div className ={styles.configRow}>
        <label htmlFor="redThreshold" className ="form-label mb-0">Red Threshold</label>
        <input id="redThreshold" type="number" className="form-control form-control-sm" min="0" step="1" value={red} onChange={(e)=>setRed(e.target.value)}/>
      </div>
      <div className ={styles.configRow}>
        <label htmlFor="greenThreshold" className="form-label mb-0">Green Threshold</label>
        <input id="greenThreshold" type="number " className="form-control form-control sm" min="1" step="1" value={green} onChange={(e)=>setGreen(e.target.value)}/>
      </div>
      <div className="{styles.configRow">
        <label htmlFor="activityMetric" className="form-label mb-0">Activity Metric</label>
        <input id="activityMetric" className="form-control form control-sm" value="Commits" readOnly/>
      </div>
      <div className={styles.configRow}>
        <label htmlFor="timeWindow" className="form-label mb-0">Time Window</label>
        <input id="timeWindow" className="form-control forn-control-sm" value="7 days" readOnly />
      </div>
      <h6 className="text-secondary small mt-3">Rule Preview</h6>
      <div className={styles.rulePreview}>
        <strong>Trigger Conditions</strong>
        <p className ="text-danger mt-2 mb-1">
          Red: Fewer than {red} commits
        </p>
        <p className= "text-body mb-1">
          Amber: Atleast {red} but fewer than {green} commits

        </p>
        <p className ="text-success mb-0">
          Green: {green} commits or more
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
        <button type="button" className ="btn btn-success btn-sm"
        disabled={!isValid} onClick={()=> onSave(Number(red),Number(green))}>Save Rule</button>
      </div>
      
    </div>
   </div>
  );
}