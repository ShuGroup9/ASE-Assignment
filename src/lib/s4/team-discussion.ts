import "server-only";

import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db/client";
import { team, teamDiscussion, teamMember } from "@/db/engagement/schema";
import { removeComment, toggleReaction } from "@/components/s4/comment-tree";
import { MAX_COMMENT_LENGTH, REACTIONS, type CommentChangeResult, type CommentUser } from "@/components/s4/types";

const id = z.uuid();
const body = z.string().trim().min(1).max(MAX_COMMENT_LENGTH);
const changes = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("add"), body, parentId: id.nullable() }),
  z.object({ kind: z.literal("edit"), id, body }),
  z.object({ kind: z.literal("delete"), id }),
  z.object({ kind: z.literal("react"), id, reaction: z.enum(REACTIONS) }),
]);

function discussionMembership(projectId: number, teamId: number, viewer: CommentUser) {
  if (viewer.role !== "supervisor" && viewer.role !== "student") {
    throw new Error("Access denied");
  }
  return and(eq(team.projectId, projectId), eq(team.id, teamId), eq(teamMember.userId, viewer.id));
}

export async function readTeamDiscussion(projectId: number, teamId: number, viewer: CommentUser) {
  const membership = discussionMembership(projectId, teamId, viewer);
  const [thread] = await db("engagement")
    .select({ comments: teamDiscussion.comments })
    .from(team)
    .innerJoin(teamMember, eq(teamMember.teamId, team.id))
    .leftJoin(teamDiscussion, eq(teamDiscussion.teamId, team.id))
    .where(membership)
    .limit(1);

  if (!thread) throw new Error("Access denied");
  return thread.comments ?? [];
}

export async function changeTeamDiscussion(
  projectId: number,
  teamId: number,
  viewer: CommentUser,
  input: unknown,
): Promise<CommentChangeResult | null> {
  const membership = discussionMembership(projectId, teamId, viewer);
  const parsed = changes.safeParse(input);
  if (!parsed.success) return null;
  const change = parsed.data;

  return db("engagement").transaction(async (tx) => {
    const [member] = await tx.select({ id: teamMember.id })
      .from(team)
      .innerJoin(teamMember, eq(teamMember.teamId, team.id))
      .where(membership)
      .limit(1)
      .for("share");
    if (!member) throw new Error("Access denied");

    await tx.insert(teamDiscussion).values({ teamId }).onConflictDoNothing();
    // Serialize updates to a team's thread, including the first concurrent posts.
    const [thread] = await tx.select().from(teamDiscussion).where(eq(teamDiscussion.teamId, teamId)).for("update");
    const comments = thread.comments;
    let next: CommentChangeResult;

    if (change.kind === "add") {
      if (change.parentId && !comments.some((comment) => comment.id === change.parentId && !comment.deleted)) {
        return null;
      }
      const addedId = randomUUID();
      next = {
        addedId,
        comments: [...comments, {
          id: addedId,
          parentId: change.parentId,
          author: viewer,
          body: change.body,
          createdAt: new Date().toISOString(),
          reactions: {},
        }],
      };
    } else {
      const target = comments.find((comment) => comment.id === change.id);
      if (!target || target.deleted || (change.kind !== "react" && target.author.id !== viewer.id)) return null;

      switch (change.kind) {
        case "edit":
          if (target.body === change.body) return { comments };
          next = {
            comments: comments.map((comment) => comment.id === target.id
              ? { ...comment, body: change.body, editedAt: new Date().toISOString() }
              : comment),
          };
          break;
        case "delete":
          next = { comments: removeComment(comments, target.id) };
          break;
        case "react":
          next = { comments: toggleReaction(comments, target.id, change.reaction, viewer.id) };
          break;
      }
    }

    await tx.update(teamDiscussion).set({ comments: next.comments }).where(eq(teamDiscussion.teamId, teamId));
    return next;
  });
}
