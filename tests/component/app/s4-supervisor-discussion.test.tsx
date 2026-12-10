import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import ActivityDashboard from "@/components/s2/ActivityDashboard";
import type { Comment, CommentUser } from "@/components/s4/types";
import { loadDiscussion, saveDiscussion } from "@/app/(app)/supervisor/activity/discussion-actions";

vi.mock("@/app/(app)/supervisor/activity/discussion-actions", () => ({
  loadDiscussion: vi.fn(),
  saveDiscussion: vi.fn(),
}));
vi.mock("@/lib/s2/alert-actions", () => ({
  saveAlertConfiguration: vi.fn(),
  evaluateActivity: vi.fn(),
  acknowledgeAlert: vi.fn(),
}));

it("defaults to the activity table and posts nested replies only to the selected team", async () => {
  const viewer = { id: "supervisor", displayName: "Supervisor", role: "supervisor" } satisfies CommentUser;
  const parent: Comment = {
    id: "note",
    parentId: null,
    author: { id: "student", displayName: "Student", role: "student" },
    body: "First team note",
    createdAt: "2026-08-12T19:14:00Z",
    reactions: {},
  };
  const reply: Comment = {
    ...parent,
    id: "reply",
    parentId: parent.id,
    author: viewer,
    body: "Supervisor reply",
  };
  vi.mocked(loadDiscussion).mockImplementation(async (_projectId, teamId) => teamId === 10 ? [parent] : []);
  vi.mocked(saveDiscussion).mockResolvedValue({ comments: [parent, reply], addedId: reply.id });
  render(
    <ActivityDashboard
      viewer={viewer}
      projects={[{ projectId: 1, projectName: "Project" }]}
      teams={[
        { teamId: 10, teamName: "First team", projectId: 1 },
        { teamId: 11, teamName: "Second team", projectId: 1 },
      ]}
      teamActivities={[]}
      projectRules={[]}
      notifications={[]}
    />,
  );

  expect(screen.queryByRole("tablist")).toBeNull();
  const teamSelect = screen.getByRole("combobox", { name: "Team" });
  fireEvent.change(teamSelect, { target: { value: "10" } });
  const activityTab = screen.getByRole("tab", { name: "Activity" });
  expect(activityTab).toHaveAttribute("aria-selected", "true");
  expect(screen.getByRole("table")).toBeVisible();
  expect(loadDiscussion).not.toHaveBeenCalled();

  fireEvent.keyDown(activityTab, { key: "ArrowRight" });
  const notesTab = screen.getByRole("tab", { name: "Notes and comments" });
  expect(notesTab).toHaveFocus();
  expect(screen.queryByRole("table")).toBeNull();
  const note = await screen.findByRole("article", { name: "Comment by Student" });
  fireEvent.click(within(note).getByRole("button", { name: /^Reply/ }));
  fireEvent.change(screen.getByRole("textbox", { name: "Reply to Student" }), { target: { value: reply.body } });
  fireEvent.click(screen.getByRole("button", { name: "Reply" }));
  const posted = await screen.findByRole("article", { name: "Comment by Supervisor" });
  expect(within(posted).getByText(reply.body)).toBeVisible();
  expect(saveDiscussion).toHaveBeenCalledWith(1, 10, { kind: "add", parentId: parent.id, body: reply.body });

  fireEvent.change(teamSelect, { target: { value: "11" } });
  expect(await screen.findByText("No comments yet. Start the discussion below.")).toBeVisible();
  expect(loadDiscussion).toHaveBeenCalledWith(1, 11);
  expect(screen.queryByText(reply.body)).toBeNull();
});
