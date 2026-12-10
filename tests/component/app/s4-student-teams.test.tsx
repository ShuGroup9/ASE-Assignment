import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import Dashboard from "@/app/(app)/dashboard/page";
import StudentTeamPage from "@/app/(app)/student/teams/[teamId]/page";
import type { Comment, CommentUser } from "@/components/s4/types";
import { requirePageSession, requireRole } from "@/lib/auth/session";
import { getTeamActivity } from "@/lib/s2/activity-repository";
import { findStudentTeam, listStudentTeams } from "@/lib/s4/student-teams";
import { changeTeamDiscussion, readTeamDiscussion } from "@/lib/s4/team-discussion";

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({ requirePageSession: vi.fn(), requireRole: vi.fn() }));
vi.mock("@/lib/s2/activity-repository", () => ({ getTeamActivity: vi.fn() }));
vi.mock("@/lib/s4/student-teams", () => ({ findStudentTeam: vi.fn(), listStudentTeams: vi.fn() }));
vi.mock("@/lib/s4/team-discussion", () => ({ changeTeamDiscussion: vi.fn(), readTeamDiscussion: vi.fn() }));
vi.mock("@/components/ActivityChart", () => ({
  default: ({ title, data }: { title: string; data: { label: string }[] }) => (
    <section><h2>{title}</h2><p>{data.map(({ label }) => label).join(", ")}</p></section>
  ),
}));

const viewer = { id: "student", displayName: "Alex Lee", role: "student" } satisfies CommentUser;
const team = {
  id: 10, name: "Team 10", projectId: 1, projectName: "Demo project",
  lastCommentAt: "2026-08-12T19:14:00Z",
};

beforeEach(() => {
  vi.resetAllMocks();
  const session = {
    userId: viewer.id,
    displayName: viewer.displayName,
    role: viewer.role,
    csrfToken: "csrf",
    idleExpiresAt: new Date(),
  };
  vi.mocked(requirePageSession).mockResolvedValue(session);
  vi.mocked(requireRole).mockResolvedValue(session);
});

it("links from the dashboard to the student's teams and shows members and discussion recency", async () => {
  vi.mocked(listStudentTeams).mockResolvedValue([{ ...team, members: [viewer] }]);
  render(await Dashboard());
  expect(listStudentTeams).toHaveBeenCalledWith(viewer.id);
  expect(screen.getByRole("link", { name: team.name })).toHaveAttribute("href", "/student/teams/10");
  expect(screen.getByText(team.projectName)).toBeVisible();
  expect(within(screen.getByRole("list", { name: "Team members" })).getByText(viewer.displayName)).toBeInTheDocument();
  expect(screen.getByText("12 Aug 2026")).toHaveAttribute("datetime", team.lastCommentAt);
});

it("shows the team's graph above its discussion and saves comments as the signed-in student", async () => {
  vi.mocked(findStudentTeam).mockResolvedValue(team);
  vi.mocked(getTeamActivity).mockResolvedValue([
    {
      studentId: viewer.id,
      studentName: viewer.displayName,
      projectId: 1,
      commits: 4,
      pullRequests: 1,
      trelloCards: 2,
      githubAvailable: true,
      trelloAvailable: true,
    },
  ]);
  vi.mocked(readTeamDiscussion).mockResolvedValue([]);
  const comment: Comment = {
    id: "new-note", parentId: null, author: viewer, body: "Team progress",
    createdAt: "2026-08-12T19:14:00Z", reactions: {},
  };
  vi.mocked(changeTeamDiscussion).mockResolvedValue({ comments: [comment], addedId: comment.id });
  render(await StudentTeamPage({ params: Promise.resolve({ teamId: "10" }) }));

  const headings = screen.getAllByRole("heading", { level: 2 });
  expect(headings[0]).toHaveTextContent("Team activity");
  expect(headings[1]).toHaveTextContent("Notes and comments");
  expect(readTeamDiscussion).toHaveBeenCalledWith(1, 10, viewer);
  fireEvent.change(screen.getByRole("textbox", { name: "Add a comment" }), { target: { value: comment.body } });
  fireEvent.click(screen.getByRole("button", { name: "Comment" }));
  expect(await screen.findByRole("article", { name: "Comment by Alex Lee" })).toBeVisible();
  expect(changeTeamDiscussion).toHaveBeenCalledWith(1, 10, viewer, { kind: "add", body: comment.body, parentId: null });
});

it("returns a 404 for another team's URL before reading activity or comments", async () => {
  vi.mocked(findStudentTeam).mockResolvedValue(undefined);
  await expect(StudentTeamPage({ params: Promise.resolve({ teamId: "11" }) }))
    .rejects.toMatchObject({ digest: "NEXT_HTTP_ERROR_FALLBACK;404" });
  expect(findStudentTeam).toHaveBeenCalledWith(viewer.id, 11);
  expect(getTeamActivity).not.toHaveBeenCalled();
  expect(readTeamDiscussion).not.toHaveBeenCalled();
});
