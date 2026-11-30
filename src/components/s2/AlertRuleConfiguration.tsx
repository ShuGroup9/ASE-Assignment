"use client";

import { useState } from "react";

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
    <div className="card shadow-sm mx-auto my-4"
      style={{ maxWidth: "550px", borderRadius: "16px" }}>
      <div className="card-body p-4">
        <h4>Alert Rule Configuration</h4>
        <hr />
        <h6 className="text-secondary">ALERT CONDITION</h6>
        <p className="text-secondary small">
          Define when alerts should be triggered based on
          recorded student activity.</p>
        <div className="mb-3">
          <label htmlFor="redThreshold" className="form-label">
            Red Threshold</label>
          <input
            id="redThreshold"
            type="number"
            className="form-control"
            min="0"
            step="1"
            value={red}onChange={(e) => setRed(e.target.value)}/>
        </div>

        <div className="mb-3">
          <label htmlFor="greenThreshold" className="form-label">
            Green Threshold
          </label>
          <input
            id="greenThreshold"
            type="number"
            className="form-control"
            min="1"
            step="1"
            value={green} onChange={(e) => setGreen(e.target.value)}/>
        </div>

        <div className="mb-3">
          <label htmlFor="activityMetric" className="form-label">
            Activity Metric
          </label>
          <input
            id="activityMetric"
            className="form-control"
            value="Commits"
            readOnly
/>
        </div>

        <div className="mb-4">
          <label htmlFor="timeWindow" className="form-label">
            Time Window
          </label>
          <input
            id="timeWindow"
            className="form-control"
            value="7 days"
            readOnly
          />
        </div>

        <h6 className="text-secondary">RULE PREVIEW</h6>

        <div className="bg-body-tertiary border rounded p-3">
          <strong>Trigger Conditions</strong>

          <p className="text-danger mt-2 mb-1">
            Red: Fewer than {red} commits.
          </p>

          <p className="text-body mb-1">
            Amber: At least {red} but fewer than {green} commits.
          </p>

          <p className="text-success mb-0">
            Green: {green} commits or more.
          </p>
        </div>

        {!isValid && (
          <p className="text-danger small mt-3" role="alert">
            Enter valid whole numbers. The green threshold must be higher than the red threshold.</p>
        )}

        <hr />

        <div className="d-flex justify-content-end gap-2">
          <button type="button" className="btn btn-danger"onClick={onCancel}>Cancel</button>

          <button type="button" className="btn btn-success"disabled={!isValid}onClick={() => onSave(Number(red), Number(green))}>Save Rule</button>
        </div>
      </div>
    </div>
  );
}