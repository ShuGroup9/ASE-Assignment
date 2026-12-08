/**
 * @file src/components/s3/EvidenceSummary.tsx
 * @description Student evidence view header: activity totals by type for recent periods, and each tool's
 *              connection and "last synchronised" status.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */

import { ACTIVITY_TYPES, TOOL_PROVIDERS, type ActivityType, type ConnectionStatus, type ToolProvider } from "@/db/engagement/schema";
import { ACTIVITY_TYPE_LABELS, SOURCE_LABELS } from "@/lib/s3/providers";
import { formatDateTime, timeAgo } from "./format";

export interface EvidencePeriod {
  label: string;
  total: number;
  byType: Record<ActivityType, number>;
}

export interface EvidenceConnection {
  provider: ToolProvider;
  status: ConnectionStatus;
  resourceName: string | null;
  lastSyncedAt: string | null;
}

const STATUS_TEXT: Record<ConnectionStatus, string> = {
  connected: "Connected",
  error: "Needs reconnecting",
  disconnected: "Disconnected",
};

export function EvidenceSummary({ periods, connections, now }: { periods: EvidencePeriod[]; connections: EvidenceConnection[]; now?: Date }) {
  return (
    <div className="d-grid gap-4 mb-4">
      <section className="card" aria-labelledby="evidence-totals">
        <div className="card-body">
          <h2 className="h5" id="evidence-totals">Activity totals</h2>
          <div className="table-responsive">
            <table className="table align-middle mb-0">
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  {periods.map((p) => (
                    <th scope="col" key={p.label}>{p.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {ACTIVITY_TYPES.map((t) => (
                  <tr key={t}>
                    <th scope="row">{ACTIVITY_TYPE_LABELS[t]}</th>
                    {periods.map((p) => (
                      <td key={p.label}>{p.byType[t]}</td>
                    ))}
                  </tr>
                ))}
                <tr>
                  <th scope="row">Total</th>
                  {periods.map((p) => (
                    <td key={p.label}><strong>{p.total}</strong></td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section className="card" aria-labelledby="evidence-tools">
        <div className="card-body">
          <h2 className="h5" id="evidence-tools">Connected tools</h2>
          <ul className="list-unstyled mb-0">
            {TOOL_PROVIDERS.map((provider) => {
              const c = connections.find((x) => x.provider === provider);
              return (
                <li key={provider} className="mb-1">
                  <strong>{SOURCE_LABELS[provider]}:</strong>{" "}
                  {!c ? (
                    "Not connected"
                  ) : (
                    <>
                      {STATUS_TEXT[c.status]}
                      {c.resourceName && <> ({c.resourceName})</>}
                      {", last synchronised "}
                      {c.lastSyncedAt ? (
                        <time dateTime={c.lastSyncedAt} title={formatDateTime(c.lastSyncedAt)}>{timeAgo(c.lastSyncedAt, now)}</time>
                      ) : (
                        "never"
                      )}
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </div>
  );
}

export default EvidenceSummary;
