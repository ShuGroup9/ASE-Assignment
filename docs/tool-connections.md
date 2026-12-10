# Tool connections (S3)

How students connect GitHub and Trello, how activity is synced, and how other slices read it.

## Running it locally

1. Copy the new `S3` block from `.env.example` into your `.env.local`.
2. `pnpm db:migrate` (adds `tool_consent`, `tool_connection`, `sync_run`, `activity_event` to engagement_db).
3. With `S2_DEMO_MODE=true` (local/ci only) both tools work without real keys: connecting skips the GitHub/Trello
   pages and sync generates demo activity. Sign in as a demo student and open **Connected tools**.

For the real tools, set `S2_DEMO_MODE=false` and:

| Tool | Setup |
| --- | --- |
| GitHub | Create an OAuth app (GitHub > Settings > Developer settings). Callback URL: `<APP_BASE_URL>/api/connections/github/callback`. Put its id and secret in `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET`. |
| Trello | Get an API key at https://trello.com/power-ups/admin and add `<APP_BASE_URL>` as an allowed origin. Put it in `TRELLO_API_KEY`. |

Tokens are stored with S1's token vault (`src/lib/auth/token-vault.ts`, AES-256-GCM, `TOKEN_VAULT_KEY`); S3 never
handles ciphertext itself. Local/CI use a built-in dev key; staging and production must set `TOKEN_VAULT_KEY`.

## Flow

1. **Consent** (`/connections`): each tool shows what it collects, what it doesn't, why, the access asked for and
   retention. Connect stays disabled until the student ticks the box; agreeing writes `tool_consent` (with
   `NOTICE_VERSION` from `src/lib/s3/providers.ts`; bump it to ask everyone again) and an audit event.
2. **Connect**: `/api/connections/<tool>/start` sets a one-use state cookie and sends the student to the tool.
   GitHub returns to `/api/connections/github/callback?code&state`. Trello returns the token in the URL fragment to
   `/connections/trello/callback`, which posts it to `/api/connections/trello/callback`.
3. **Link**: the student picks the team repository or board (only ones their account can see), and the first sync runs.
4. **Sync**: `syncConnection()` in `src/lib/s3/sync.ts`. It fetches since the last sync (minus a day of overlap),
   upserts into `activity_event` (unique per student, source and external id, so nothing is duplicated) and records a
   `sync_run`. A rejected token sets the connection to `error` ("Needs reconnecting").
   - Scheduled: in the app server every `S3_SYNC_INTERVAL_MINUTES`, or `pnpm s3:sync` from cron.
   - Manual: "Sync now", at most once a minute.
5. **Disconnect**: `disconnectTool()` revokes the token at the tool (best effort), deletes it, marks the connection
   `disconnected` and optionally deletes that tool's activity.

## For other slices

```ts
import { getActivity, getActivitySummary } from "@/lib/s3/activity";
import { disconnectAllTools, getConnectionsFor } from "@/lib/s3/connections";

// S2 alerts: commits per student in the last 7 days (replaces demo_activity.commits)
const summary = await getActivitySummary({ teamId, studentIds, days: 7 });
summary[0].byType.commit;

// S4 evidence: one student's timeline, filtered like FR-08
const { items, total } = await getActivity({ studentIds: [id], sources: ["github"], from: "2026-12-01" });

// S2 delete workflow: stop collecting and delete collected data
await disconnectAllTools(studentId, { deleteActivity: true, actor: session });
```

Over HTTP (checks the caller may see the student): `GET /api/students/<id>/activity?source=&type=&from=&to=&q=&page=`,
`GET /api/students/<id>/connections`, and `DELETE /api/students/<id>/connections` (supervisor/admin, CSRF token
required, body `{ "deleteActivity": false }` to keep the data).

## Account deletion

When S1 erases a deleted account (`eraseDueUsers` in `src/lib/auth/user-deletion.ts`), it deletes the OAuth tokens
and calls `eraseToolData` (`src/lib/s3/erasure.ts`) to remove the student's activity, connections, sync history and
consents.

## Pages

| Page | Who | What |
| --- | --- | --- |
| `/connections` | Students | Consent, connect, linked repo/board, last synchronised, sync history, disconnect |
| `/activity` | Students | Their own filterable timeline |
| `/supervisor/students` | Supervisors | Students in their teams with tool status |
| `/supervisor/students/<id>` | Supervisors | Evidence view: totals, tool status and timeline (own teams only) |
