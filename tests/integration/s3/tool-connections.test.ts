/**
 * @file tests/integration/s3/tool-connections.test.ts
 * @description S3 against real PostgreSQL: consent, connect (encrypted token), link, sync without duplicates,
 *              sync history and status, the common activity format, access checks, and disconnect.
 *              GitHub/Trello are replaced by the fake client.
 * @owner Samuel Fearnley (@botboy17)
 * @slice Slice3
 */
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { auditEvent, oauthToken, user } from "@/db/auth/schema";
import { activityEvent, project, syncRun, team, teamMember, toolConnection } from "@/db/engagement/schema";
import { db } from "@/db/client";
import { useTestDatabase } from "../../helpers/db";
import { setToolClientFactory } from "@/lib/s3/clients";
import { createFakeClient } from "@/lib/s3/clients/fake";
import {
  completeConnection,
  disconnectAllTools,
  disconnectTool,
  getToolOverview,
  hasCurrentConsent,
  linkResource,
  recordConsent,
} from "@/lib/s3/connections";
import { syncAllConnections, syncConnection } from "@/lib/s3/sync";
import { getActivity, getActivitySummary } from "@/lib/s3/activity";
import { canViewStudent } from "@/lib/s3/teams";
import { ToolAuthError } from "@/lib/s3/types";
import { eraseDueUsers } from "@/lib/auth/user-deletion";
import { toolConsent } from "@/db/engagement/schema";
import type { ToolProvider } from "@/db/engagement/schema";

vi.mock("@/db/client", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/db/client")>()), db: vi.fn() }));

const ARGON2_HASH = "$argon2id$v=19$m=19456,t=2,p=1$c2FsdHNhbHQ$aGFzaGhhc2hoYXNoaGFzaA";
const STUDENT = "00000000-0000-4000-8000-000000000001";
const OTHER_STUDENT = "00000000-0000-4000-8000-000000000002";
const SUPERVISOR = "00000000-0000-4000-8000-000000000101";
const OTHER_SUPERVISOR = "00000000-0000-4000-8000-000000000102";
const student = { userId: STUDENT, role: "student" as const };
const NOW = new Date("2026-12-07T12:00:00Z");

describe("S3 tool connections", () => {
  const engagement = useTestDatabase("engagement");
  const auth = useTestDatabase("auth");
  const sessions = useTestDatabase("session");
  let teamId: number;
  let otherTeamId: number;
  let projectId: number;

  beforeEach(async () => {
    vi.mocked(db).mockImplementation(((name: string) => (name === "auth" ? auth.db : engagement.db)) as typeof db);
    setToolClientFactory((provider) => createFakeClient(provider, () => NOW));

    await auth.db.insert(user).values(
      [
        [STUDENT, "student"],
        [OTHER_STUDENT, "student"],
        [SUPERVISOR, "supervisor"],
        [OTHER_SUPERVISOR, "supervisor"],
      ].map(([id, role]) => ({ id, email: `${id}@example.ac.uk`, displayName: id, role: role as "student" | "supervisor", passwordHash: ARGON2_HASH })),
    );
    [{ id: projectId }] = await engagement.db.insert(project).values({ name: "Project" }).returning();
    const [t9, t10] = await engagement.db.insert(team).values([{ projectId, name: "Team 9" }, { projectId, name: "Team 10" }]).returning();
    teamId = t9.id;
    otherTeamId = t10.id;
    await engagement.db.insert(teamMember).values([
      { teamId: t9.id, userId: STUDENT },
      { teamId: t9.id, userId: SUPERVISOR },
      { teamId: t10.id, userId: OTHER_STUDENT },
      { teamId: t10.id, userId: OTHER_SUPERVISOR },
    ]);
  });

  afterEach(() => setToolClientFactory(undefined));

  async function connectAndLink(provider: ToolProvider = "github") {
    await recordConsent(student, provider, NOW);
    await completeConnection(student, provider, { accessToken: `secret-${provider}-token`, scopes: ["read"] }, NOW);
    const resourceId = provider === "github" ? "demo-org/group-project" : "fakeboard01";
    return linkResource(student, provider, resourceId);
  }

  it("won't connect without consent to the current notice", async () => {
    expect(await hasCurrentConsent(STUDENT, "github")).toBe(false);
    await expect(completeConnection(student, "github", { accessToken: "t", scopes: ["x"] })).rejects.toMatchObject({ code: "consent_required" });
    await recordConsent(student, "github");
    expect(await hasCurrentConsent(STUDENT, "github")).toBe(true);
  });

  it("stores the token encrypted, never in plain text", async () => {
    await connectAndLink();
    const [row] = await auth.db.select().from(oauthToken).where(eq(oauthToken.userId, STUDENT));
    expect(row.accessTokenEnc.toString("utf8")).not.toContain("secret-github-token");
    expect(row.accessTokenEnc.length).toBeGreaterThan(29);
  });

  it("refuses a repository the student's account can't see", async () => {
    await recordConsent(student, "github");
    await completeConnection(student, "github", { accessToken: "t", scopes: ["x"] });
    await expect(linkResource(student, "github", "someone/else")).rejects.toMatchObject({ code: "unknown_resource" });
  });

  it("links the repository to the team the student picks, and only to one of their own teams", async () => {
    await engagement.db.insert(teamMember).values({ teamId: otherTeamId, userId: STUDENT });
    await recordConsent(student, "github", NOW);
    await completeConnection(student, "github", { accessToken: "t", scopes: ["x"] }, NOW);

    const linked = await linkResource(student, "github", "demo-org/group-project", otherTeamId);
    expect(linked.teamId).toBe(otherTeamId);
    await syncConnection(linked.id, "initial", NOW);
    const events = await engagement.db.select().from(activityEvent);
    expect(events.length).toBeGreaterThan(0);
    expect(events.every((e) => e.teamId === otherTeamId)).toBe(true);

    // Moving it back re-files the re-fetched activity under the chosen team.
    const moved = await linkResource(student, "github", "demo-org/group-project", teamId);
    await syncConnection(moved.id, "manual", NOW);
    expect((await engagement.db.select().from(activityEvent)).every((e) => e.teamId === teamId)).toBe(true);

    // Reconnecting the same account keeps the chosen team and repository.
    await completeConnection(student, "github", { accessToken: "t2", scopes: ["x"] }, NOW);
    const [github] = await getToolOverview(STUDENT);
    expect(github.connection).toMatchObject({ teamId, resourceName: "demo-org/group-project" });
  });

  it("refuses to link to a team the student isn't in", async () => {
    await recordConsent(student, "github");
    await completeConnection(student, "github", { accessToken: "t", scopes: ["x"] });
    await expect(linkResource(student, "github", "demo-org/group-project", otherTeamId)).rejects.toMatchObject({ code: "unknown_team" });
  });

  it("syncs activity in the common format, without duplicates on re-sync, and records each run", async () => {
    const connection = await connectAndLink();
    const first = await syncConnection(connection.id, "initial", NOW);
    expect(first).toMatchObject({ status: "success" });
    const added = first.status === "success" ? first.added : 0;
    expect(added).toBeGreaterThan(0);

    const second = await syncConnection(connection.id, "manual", new Date(NOW.getTime() + 3600000));
    expect(second).toMatchObject({ status: "success", added: 0 });

    const events = await engagement.db.select().from(activityEvent);
    expect(events).toHaveLength(added);
    expect(events.every((e) => e.studentId === STUDENT && e.teamId === teamId && e.projectId === projectId && e.source === "github")).toBe(true);

    const [github] = await getToolOverview(STUDENT);
    expect(github.connection).toMatchObject({ status: "connected", lastSyncStatus: "success", resourceName: "demo-org/group-project" });
    expect(github.connection?.lastSyncedAt?.toISOString()).toBe(new Date(NOW.getTime() + 3600000).toISOString());
    expect(github.recentRuns.map((r) => [r.trigger, r.status])).toEqual([
      ["manual", "success"],
      ["initial", "success"],
    ]);
  });

  it("filters the timeline and summarises counts for S2", async () => {
    const gh = await connectAndLink("github");
    const tr = await connectAndLink("trello");
    await syncConnection(gh.id, "initial", NOW);
    await syncConnection(tr.id, "initial", NOW);

    const all = await getActivity({ studentIds: [STUDENT], pageSize: 500 });
    expect(all.items.length).toBe(all.total);
    expect(new Set(all.items.map((i) => i.source))).toEqual(new Set(["github", "trello"]));
    expect([...all.items].sort((a, b) => b.occurredAt.getTime() - a.occurredAt.getTime())).toEqual(all.items);

    const trelloOnly = await getActivity({ studentIds: [STUDENT], sources: ["trello"], pageSize: 500 });
    expect(trelloOnly.items.every((i) => i.source === "trello")).toBe(true);
    const commits = await getActivity({ studentIds: [STUDENT], types: ["commit"], from: "2026-12-06", to: "2026-12-07" });
    expect(commits.items.every((i) => i.type === "commit" && i.occurredAt >= new Date("2026-12-06T00:00:00Z"))).toBe(true);
    expect((await getActivity({ studentIds: [OTHER_STUDENT] })).total).toBe(0);

    const [summary] = await getActivitySummary({ teamId, studentIds: [STUDENT, OTHER_STUDENT], days: 7 }, NOW);
    const recent = await getActivity({ studentIds: [STUDENT], from: "2026-11-30", pageSize: 500 });
    expect(summary.studentId).toBe(STUDENT);
    expect(summary.total).toBe(recent.items.filter((i) => i.occurredAt >= new Date(NOW.getTime() - 7 * 86400000) && i.occurredAt < NOW).length);
    expect(summary.bySource.github + summary.bySource.trello).toBe(summary.total);
    const other = (await getActivitySummary({ studentIds: [STUDENT, OTHER_STUDENT], days: 7 }, NOW)).find((s) => s.studentId === OTHER_STUDENT);
    expect(other?.total).toBe(0);
  });

  it("marks the connection for reconnecting when the tool rejects the token", async () => {
    const connection = await connectAndLink();
    setToolClientFactory((provider) => ({
      ...createFakeClient(provider),
      fetchActivity: async () => {
        throw new ToolAuthError();
      },
    }));
    const outcome = await syncConnection(connection.id, "scheduled", NOW);
    expect(outcome).toMatchObject({ status: "failed", needsReconnect: true });
    const [row] = await engagement.db.select().from(toolConnection);
    expect(row).toMatchObject({ status: "error", lastSyncStatus: "failed" });
    expect((await syncAllConnections()).connections).toBe(0);
  });

  it("only lets supervisors see students in their own teams", async () => {
    expect(await canViewStudent({ userId: SUPERVISOR, role: "supervisor" }, STUDENT)).toBe(true);
    expect(await canViewStudent({ userId: OTHER_SUPERVISOR, role: "supervisor" }, STUDENT)).toBe(false);
    expect(await canViewStudent({ userId: STUDENT, role: "student" }, STUDENT)).toBe(true);
    expect(await canViewStudent({ userId: STUDENT, role: "student" }, OTHER_STUDENT)).toBe(false);
    expect(await canViewStudent({ userId: SUPERVISOR, role: "admin" }, OTHER_STUDENT)).toBe(true);
  });

  it("disconnects: deletes the token, stops syncing, keeps or deletes activity as asked, and audits it", async () => {
    const gh = await connectAndLink("github");
    const tr = await connectAndLink("trello");
    await syncConnection(gh.id, "initial", NOW);
    await syncConnection(tr.id, "initial", NOW);
    const trelloCount = (await getActivity({ studentIds: [STUDENT], sources: ["trello"] })).total;

    const kept = await disconnectTool(STUDENT, "github", { actor: student });
    expect(kept).toMatchObject({ wasConnected: true, activityDeleted: 0 });
    expect((await getActivity({ studentIds: [STUDENT], sources: ["github"] })).total).toBeGreaterThan(0);
    expect(await syncConnection(gh.id, "manual")).toMatchObject({ status: "skipped", reason: "disconnected" });

    // S2 delete workflow: a supervisor removes every tool and its data.
    const results = await disconnectAllTools(STUDENT, { deleteActivity: true, actor: { userId: SUPERVISOR, role: "supervisor" } });
    expect(results.find((r) => r.provider === "trello")).toMatchObject({ wasConnected: true, activityDeleted: trelloCount });
    expect((await getActivity({ studentIds: [STUDENT] })).total).toBe(0);
    expect(await auth.db.select().from(oauthToken)).toHaveLength(0);
    expect((await engagement.db.select().from(toolConnection)).every((c) => c.status === "disconnected")).toBe(true);
    expect((await engagement.db.select().from(syncRun)).length).toBe(2);

    const audits = await auth.db.select().from(auditEvent).where(eq(auditEvent.action, "TOOL_DISCONNECT"));
    expect(audits.map((a) => [a.actorUserId, a.source])).toContainEqual([SUPERVISOR, "S3"]);
  });

  it("reconnecting the same account keeps the linked repository", async () => {
    await connectAndLink();
    await disconnectTool(STUDENT, "github", { actor: student });
    await completeConnection(student, "github", { accessToken: randomBytes(8).toString("hex"), scopes: ["x"] });
    const [row] = await engagement.db.select().from(toolConnection);
    expect(row).toMatchObject({ status: "connected", resourceId: "demo-org/group-project", disconnectedAt: null });
  });

  it("erasing a deleted account (S1) also removes all of that student's S3 data", async () => {
    const gh = await connectAndLink("github");
    await syncConnection(gh.id, "initial", NOW);
    await auth.db.update(user).set({ deletionDueAt: new Date(NOW.getTime() - 1000) }).where(eq(user.id, STUDENT));
    expect(await eraseDueUsers(NOW, { auth: auth.db, session: sessions.db, engagement: engagement.db })).toBe(1);
    expect(await engagement.db.select().from(activityEvent)).toHaveLength(0);
    expect(await engagement.db.select().from(toolConnection)).toHaveLength(0);
    expect(await engagement.db.select().from(syncRun)).toHaveLength(0);
    expect(await engagement.db.select().from(toolConsent)).toHaveLength(0);
    expect(await auth.db.select().from(oauthToken)).toHaveLength(0);
  });
});
