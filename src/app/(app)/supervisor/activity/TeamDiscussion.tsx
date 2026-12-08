"use client";

import { useEffect, useState } from "react";
import CommentThread from "@/components/s4/CommentThread";
import type { Comment, CommentUser } from "@/components/s4/types";
import { loadDiscussion, saveDiscussion } from "./discussion-actions";

export default function TeamDiscussion({ projectId, teamId, viewer }: {
  projectId: number;
  teamId: number;
  viewer: CommentUser;
}) {
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    let current = true;
    void loadDiscussion(projectId, teamId).then(
      (result) => { if (current) setComments(result); },
      () => { if (current) setLoadFailed(true); },
    );
    return () => { current = false; };
  }, [projectId, teamId, attempt]);

  if (loadFailed) {
    return (
      <div role="alert">
        <p>Could not load notes and comments.</p>
        <button type="button" className="btn btn-outline-primary" onClick={() => {
          setLoadFailed(false);
          setAttempt((previous) => previous + 1);
        }}>Try again</button>
      </div>
    );
  }

  if (!comments) return <p role="status">Loading notes and comments…</p>;

  return (
    <CommentThread
      initialComments={comments}
      viewer={viewer}
      saveCommentAction={(change) => saveDiscussion(projectId, teamId, change)}
    />
  );
}
