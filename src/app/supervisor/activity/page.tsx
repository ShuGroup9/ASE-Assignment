"use client";
import{useState} from "react";


import { getAlertLevel } from "../../../lib/s2/alert-service";
import { mockActivity } from "../../../lib/s2/mock-activity";
import AlertRuleConfiguration from "../../../components/s2/AlertRuleConfiguration";
export default function ActivityPage() {
  const [redThreshold, setRedThreshold] = useState(10);
  const [greenThreshold, setGreenThreshold] = useState(20);
  const [showConfig, setShowConfig] = useState(false);
  
  
  return (
    <main className="container mt-5">
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h1>Student Activity</h1>

        <button className="btn btn-outline-secondary"onClick={() => setShowConfig(true)}>⚙️ Configure Alerts</button>
      </div>

      <p>View recorded student activity over the last 7 days.</p>
      {showConfig && (
        <AlertRuleConfiguration
        redThreshold={redThreshold}
        greenThreshold={greenThreshold}
        onSave={(red,green)=>{
          setRedThreshold(red);
          setGreenThreshold(green);
          setShowConfig(false);
        }}
        onCancel ={() =>setShowConfig(false)}
        />
      )}
      <table className="table table-striped table-bordered">
        <thead>
          <tr>
            <th>Student</th>
            <th>Commits</th>
            <th>Pull Requests</th>
            <th>Trello Cards</th>
            <th>Activity Level</th>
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
                <td>{student.studentName}</td>
                <td>{student.commits}</td>
                <td>{student.pullRequests}</td>
                <td>{student.trelloCards}</td>
                <td>
                  <span
                    className={`badge ${
                      level === "Red"
                        ? "bg-danger"
                        : level === "Amber"
                          ? "bg-warning text-dark"
                          : "bg-success"
                    }`}
                  >
                    {level}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </main>
  );
}