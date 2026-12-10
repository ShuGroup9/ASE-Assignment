export type AlertStatus ="Active"| "Acknowledged"| "Resolved";
export type AlertSeverity ="Red"|"Amber";
export type ActivityMetric ="commits"| "pullRequests"| "trelloCards";
export type ActivityTimeWindow = 7|14|30;

export interface SupervisorAlert{
    id:string;
    studentId: string;
    studentName:string;
    projectId:number;
    severity:AlertSeverity;
    status:AlertStatus;
    triggerCondition:string;
    recordedActivity:number;
    threshold:number;
    createdAt:string;
}