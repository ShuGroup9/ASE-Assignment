import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import PreviewPage from "@/app/(app)/comments-preview/page";
import { savePreviewComment } from "@/app/(app)/comments-preview/actions";
import { requirePageSession } from "@/lib/auth/session";
import { readComments } from "@/lib/s4/comment-preview";

const files = vi.hoisted(() => new Map<string, string>());
vi.mock("node:fs/promises", () => ({
  mkdir: vi.fn(),
  readFile: vi.fn(async (path: string) => {
    if (!files.has(path)) throw Object.assign(new Error("Missing file"), { code: "ENOENT" });
    return files.get(path);
  }),
  writeFile: vi.fn(async (path: string, contents: string) => { files.set(path, contents); }),
  rename: vi.fn(async (source: string, target: string) => {
    files.set(target, files.get(source)!);
    files.delete(source);
  }),
  unlink: vi.fn(async (path: string) => { files.delete(path); }),
}));

vi.mock("@/lib/auth/session", () => ({ requirePageSession: vi.fn() }));

beforeEach(() => {
  files.clear();
  vi.mocked(requirePageSession).mockResolvedValue({
    userId: "demo-user",
    displayName: "Signed-in student",
    role: "student",
    idleExpiresAt: new Date(),
    csrfToken: "csrf",
  });
});

describe("Slice 4 comments preview", () => {
  it("posts comments and nested replies, then loads them again for the same account", async () => {
    const page = render(await PreviewPage());
    const composer = screen.getByRole("textbox", { name: "Add a comment" });
    fireEvent.change(composer, { target: { value: "I added my test results." } });
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));
    const article = await screen.findByRole("article", { name: "Comment by Signed-in student" });
    expect(article).toHaveTextContent("I added my test results.");
    expect(composer).toHaveValue("");

    fireEvent.click(within(article).getByRole("button", { name: /^Reply/ }));
    const reply = screen.getByRole("textbox", { name: "Reply to Signed-in student" });
    fireEvent.change(reply, { target: { value: "The results cover two viewport sizes." } });
    fireEvent.click(screen.getByRole("button", { name: "Reply" }));
    await screen.findByText("The results cover two viewport sizes.");

    page.unmount();
    render(await PreviewPage());
    expect(screen.getByText("I added my test results.")).toBeInTheDocument();
    expect(screen.getByText("The results cover two viewport sizes.")).toBeInTheDocument();
    const comments = await readComments("demo-user");
    const posted = comments.find((comment) => comment.body === "I added my test results.");
    expect(posted?.author.id).toBe("demo-user");
    expect(comments.find((comment) => comment.body === "The results cover two viewport sizes.")?.parentId).toBe(posted?.id);
    expect((await readComments("another-user")).some((comment) => comment.author.id === "demo-user")).toBe(false);
  });

  it("retains a draft after a failed write and retries", async () => {
    const { writeFile } = await import("node:fs/promises");
    vi.mocked(writeFile).mockRejectedValueOnce(new Error("Write failed"));
    render(await PreviewPage());
    const composer = screen.getByRole("textbox", { name: "Add a comment" });
    fireEvent.change(composer, { target: { value: "Keep my draft." } });
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save");
    expect(composer).toHaveValue("Keep my draft.");
    await waitFor(() => expect(screen.getByRole("button", { name: "Comment" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));
    expect(await screen.findByText("Keep my draft.")).toBeInTheDocument();
  });

  it("keeps both concurrent posts and rejects edits to sample comments", async () => {
    const results = await Promise.all([
      savePreviewComment({ kind: "add", parentId: null, body: "First post" }),
      savePreviewComment({ kind: "add", parentId: null, body: "Second post" }),
    ]);
    expect(results.every((result) => result?.addedId)).toBe(true);
    expect((await readComments("demo-user")).map((comment) => comment.body)).toEqual(
      expect.arrayContaining(["First post", "Second post"]),
    );
    await expect(savePreviewComment({ kind: "edit", id: "sample-note", body: "Replace it" })).resolves.toBeNull();
    await expect(savePreviewComment({ kind: "add", parentId: "missing", body: "Reply" })).resolves.toBeNull();
  });
});
