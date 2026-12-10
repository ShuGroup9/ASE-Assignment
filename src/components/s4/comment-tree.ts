import type { Comment, CommentNode, Reaction } from "./types";

export function buildTree(comments: Comment[]): CommentNode[] {
  const nodes = new Map<string, CommentNode>(comments.map((c) => [c.id, { ...c, replies: [] }]));
  const roots: CommentNode[] = [];
  for (const node of [...nodes.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const parent = node.parentId ? nodes.get(node.parentId) : undefined;
    (parent ? parent.replies : roots).push(node);
  }
  return roots;
}

export function countReplies(node: CommentNode): number {
  return node.replies.reduce((total, reply) => total + (reply.deleted ? 0 : 1) + countReplies(reply), 0);
}

export function removeComment(comments: Comment[], id: string): Comment[] {
  if (comments.some((c) => c.parentId === id)) {
    return comments.map((c) => (c.id === id ? { ...c, body: "", reactions: {}, deleted: true } : c));
  }
  const target = comments.find((c) => c.id === id);
  const rest = comments.filter((c) => c.id !== id);
  const parent = rest.find((c) => c.id === target?.parentId);
  const parentIsEmpty = parent?.deleted && !rest.some((c) => c.parentId === parent.id);
  return parentIsEmpty ? removeComment(rest, parent.id) : rest;
}

export function toggleReaction(comments: Comment[], id: string, reaction: Reaction, userId: string): Comment[] {
  return comments.map((c) => {
    if (c.id !== id) return c;
    const users = c.reactions[reaction] ?? [];
    const next = users.includes(userId) ? users.filter((u) => u !== userId) : [...users, userId];
    return { ...c, reactions: { ...c.reactions, [reaction]: next } };
  });
}
