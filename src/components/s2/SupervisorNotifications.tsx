"use client"
import styles from "@/components/s2/SupervisorNotifications.module.css";
import { useState } from "react";
import type {SupervisorAlert} from "@/lib/s2/alert-types";

type SupervisorNotificationsProps = {
  alerts: SupervisorAlert[];
  onOpen: () => void;
  onAcknowledge:(id:string)=> void;
};

export default function SupervisorNotifcations({
    alerts,
    onOpen,
    onAcknowledge,

}:SupervisorNotificationsProps){
    const [isOpen, setIsOpen] = useState(false);
    const [selectedId, setSelectedId] = useState<string | null>(null);

    const activeAlerts = alerts.filter(
        (alert) => alert.status ==="Active"
    );

    const selectedAlert = activeAlerts.find(
        (alert) => alert.id === selectedId
    );

    return (
        <div className={`position-relative ${styles.notificationWrapper}`}>
            <button type="button" className ="btn btn-outline-secondary activity-button" onClick={()=>{
                if(!isOpen){
                    onOpen();
                }
                setIsOpen(!isOpen);
                setSelectedId(null);
            }} aria-label ="Supervisor notifications" aria-expanded={isOpen}>Notifications<span className ="badge bg-danger ms-2">{activeAlerts.length}</span></button>

        {isOpen &&(
            <div className={styles.notificationLayout}>
                <div className={`card shadow ${styles.notificationPanel}`}>
                    <div className ="card-body p-2">
                        <h6>Supervisor Notifications</h6>
                        <hr className="my-2"/>

                        {activeAlerts.length === 0&&(
                            <p className="text-secondary small mb-0">
                                No active alerts
                            </p>
                        )}

                        {activeAlerts.map((alert)=>(
                            <div
                                key={alert.id}
                                className={`${styles.notificationItem} ${alert.severity === "Red" ? styles.red : styles.amber}`}>

                                <button
                                    type="button"
                                    className={styles.iconButton}
                                    aria-label={`View details for ${alert.studentName}`}
                                    aria-expanded={selectedId === alert.id}
                                    onClick={()=>setSelectedId(selectedId === alert.id ? null : alert.id)}>
                                    <span aria-hidden="true">⚙️</span>
                                </button>

                                <div className={styles.notificationMessage}>
                                    <strong>{alert.studentName}</strong>
                                    {" has fallen below the activity threshold."}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {selectedAlert &&(
                    <div className={`card shadow ${styles.alertDetails}`}>
                        <div className={styles.detailsHeader}>
                            <strong>{selectedAlert.studentName}</strong>

                            <button
                                type="button"
                                className={styles.iconButton}
                                aria-label="Close alert details"
                                onClick={()=>setSelectedId(null)}>
                                <span aria-hidden="true">✖</span>
                            </button>
                        </div>

                        <div className={styles.detailsContent}>
                            <p>Recorded commits:<strong>{selectedAlert.recordedActivity}</strong></p>

                            <p>Threshold:<strong>{selectedAlert.threshold}</strong></p>

                            <p>Time window:<strong>7 days</strong></p>

                            <hr className="my-2"/>

                            <span>{selectedAlert.triggerCondition}</span>
                            <div className ="form-check mt-2">
                                <input type="checkbox" className="form-check-input" id="seenAlert" checked={false} onChange={(event)=>{
                                    if(event.target.checked){
                                        onAcknowledge(selectedAlert.id);
                                        setSelectedId(null);
                                    }
                                }}/><label className="form-check-label" htmlFor="seenAlert">Seen</label>
                            </div>

                        </div>
                    </div>
                )}
            </div>
        )}
        </div>
    );
}