"use client"
import {useState} from "react";
import type {SupervisorAlert} from "@/lib/s2/alert-types";

type SupervisorNotifcationsProps ={
    alerts: SupervisorAlert[];
};

export default function SupervisorNotifcations({
    alerts,

}:SupervisorNotifcationsProps){
    const [isOpen, setIsOpen] = useState(false);
    const activeAlerts = alerts.filter(
        (alert) => alert.status ==="Active"
    );
    return (
        <div className ="position-relative">
            <button type="button" className =" btn btn-outline-secondary" onClick={()=>setIsOpen(!isOpen)}aria-label ="Supervisor notifications" aria-expanded={isOpen}>Notifications<span className ="badge bg-danger ms-2">{activeAlerts.length}</span> </button>
        {isOpen &&(
            <div className ="card shadow position-absolute end-0 mt-2" style={{width:"350px", zIndex:1000}}>
                <div className ="card-body">
                    <h5>Supervisor Notifications</h5>
                    <hr/>
                    {activeAlerts.length === 0&&(
                        <p className= "text-secondary">
                            No active alerts
                        </p>
                    )}
                    {activeAlerts.map((alert)=>(
                        <div key={alert.id} className= {'alert${alert.severity==="Red" ? "alert-danger":alert-warning}'}>
                            <strong>{alert.studentName}</strong>
                            <p className ="small mb-1">
                                {alert.triggerCondition}
                            </p>
                            <p className ="small mb-0">
                                Recorded commits:{alert.recordedActivity}
                            </p>
                        </div>
                    ))}
                
                </div>
            </div>
        )}
        
        
        </div>
    );
}
