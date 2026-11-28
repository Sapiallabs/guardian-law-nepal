"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  quickCommunityCommentAction,
  toggleQuestionFollowInlineAction,
  toggleQuestionLikeAction,
  voteCommunityResponseAction,
} from "@/app/community/actions";
import { CommunityAvatar } from "@/components/community/community-avatar";
import { CommunityCitationFooter, type CommunityCitationView } from "@/components/community/community-citations";

type Comment = {
  authorId: string;
  authorImage: string | null;
  authorName: string;
  bodyText: string;
  createdAt: Date;
  id: string;
};

function CommentComposer({ answerId, questionId }: { answerId?: string; questionId?: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const submit = () => startTransition(async () => {
    const result = await quickCommunityCommentAction({ answerId, body, questionId });
    if ("ok" in result && result.ok) {
      setBody("");
      setMessage("Comment posted.");
      router.refresh();
    } else setMessage(result.error ?? "We could not post your comment.");
  });
  return <div className="mt-3 flex flex-wrap gap-2">
    <input aria-label="Write a comment" className="min-w-48 flex-1 rounded-md border bg-background px-3 py-2 text-sm" onChange={(event) => setBody(event.target.value)} placeholder="Add a comment…" value={body} />
    <button className="rounded-md border border-primary/40 px-3 py-2 text-sm font-medium text-primary hover:bg-primary/5 disabled:opacity-60" disabled={pending || !body.trim()} onClick={submit} type="button">Post</button>
    {message ? <span aria-live="polite" className="basis-full text-xs text-muted-foreground">{message}</span> : null}
  </div>;
}

export function CommunityComments({
  answerId,
  comments,
  questionId,
  signedIn,
}: {
  answerId?: string;
  comments: readonly Comment[];
  questionId?: string;
  signedIn: boolean;
}) {
  return <details className="mt-4 rounded-lg border border-muted bg-muted/20 p-3" open>
    <summary className="cursor-pointer text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Comments ({comments.length})</summary>
    {comments.length ? <div className="mt-3 space-y-3 border-t pt-3">{comments.map((comment) => <article className="flex gap-2" key={comment.id}><CommunityAvatar className="size-6 text-[10px]" image={comment.authorImage} name={comment.authorName} /><div className="min-w-0 text-sm"><Link className="font-medium text-primary hover:underline" href={`/community/users/${comment.authorId}`}>{comment.authorName}</Link><span className="ml-2 text-xs text-muted-foreground">{comment.createdAt.toLocaleDateString()}</span><p className="mt-0.5 whitespace-pre-wrap">{comment.bodyText}</p></div></article>)}</div> : <p className="mt-2 text-sm text-muted-foreground">No comments yet.</p>}
    {signedIn ? <CommentComposer answerId={answerId} questionId={questionId} /> : <Link className="mt-3 inline-block text-sm font-medium text-primary hover:underline" href="/login">Sign in to comment</Link>}
  </details>;
}

export function QuestionActionToolbar({
  citations,
  followed,
  liked,
  likeCount,
  questionId,
  signedIn,
}: {
  citations: readonly CommunityCitationView[];
  followed: boolean;
  liked: boolean;
  likeCount: number;
  questionId: string;
  signedIn: boolean;
}) {
  const [isLiked, setLiked] = useState(liked);
  const [likes, setLikes] = useState(likeCount);
  const [isFollowed, setFollowed] = useState(followed);
  const [shareMessage, setShareMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const toggleLike = () => startTransition(async () => {
    const result = await toggleQuestionLikeAction(questionId);
    if ("liked" in result) { setLiked(result.liked); setLikes(result.likeCount); }
  });
  const toggleFollow = () => startTransition(async () => {
    const result = await toggleQuestionFollowInlineAction(questionId);
    if (typeof result.followed === "boolean") setFollowed(result.followed);
  });
  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: document.title, url });
      else await navigator.clipboard.writeText(url);
      setShareMessage("Link copied.");
    } catch {
      setShareMessage("Sharing was cancelled.");
    }
  };
  return <div className="mt-5">
    <div className="flex flex-wrap items-center gap-2">
      <CommunityCitationFooter citations={citations} compact />
      {signedIn ? <>
        <button aria-pressed={isLiked} className={`rounded-full border px-3 py-1.5 text-sm font-medium disabled:opacity-60 ${isLiked ? "border-primary bg-primary text-primary-foreground" : "border-primary/40 text-primary hover:bg-primary/5"}`} disabled={pending} onClick={toggleLike} type="button">Like {likes}</button>
        <a className="rounded-full border border-primary/40 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/5" href="#community-comments">Comment</a>
        <button className="rounded-full border border-primary/40 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/5" onClick={share} type="button">Share</button>
        <button aria-pressed={isFollowed} className={`rounded-full border px-3 py-1.5 text-sm font-medium disabled:opacity-60 ${isFollowed ? "border-primary bg-primary text-primary-foreground" : "border-primary/40 text-primary hover:bg-primary/5"}`} disabled={pending} onClick={toggleFollow} type="button">{isFollowed ? "Following" : "Follow"}</button>
      </> : <><Link className="rounded-full border border-primary/40 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/5" href="/login">Sign in to like or comment</Link><button className="rounded-full border border-primary/40 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/5" onClick={share} type="button">Share</button></>}
    </div>
    {shareMessage ? <p aria-live="polite" className="mt-2 text-xs text-muted-foreground">{shareMessage}</p> : null}
  </div>;
}

export function CommunityResponseVote({
  score,
  signedIn,
  targetId,
  targetType,
  viewerVote,
}: {
  score: number;
  signedIn: boolean;
  targetId: string;
  targetType: "ANSWER" | "REPLY";
  viewerVote: -1 | 0 | 1;
}) {
  const [currentScore, setScore] = useState(score);
  const [currentVote, setVote] = useState(viewerVote);
  const [message, setMessage] = useState("");
  const [pending, startTransition] = useTransition();
  const vote = (value: -1 | 1) => startTransition(async () => {
    const result = await voteCommunityResponseAction({ targetId, targetType, value });
    if ("score" in result) { setScore(result.score); setVote(result.value as -1 | 0 | 1); setMessage(""); }
    else setMessage(result.error ?? "Vote unavailable.");
  });
  return <div className="inline-flex items-center rounded-full border" aria-label={`Response score ${currentScore}`}>
    {signedIn ? <button aria-label="Vote helpful" aria-pressed={currentVote === 1} className={`px-2 py-1.5 text-sm ${currentVote === 1 ? "bg-primary/10 text-primary" : "text-primary hover:bg-muted"}`} disabled={pending} onClick={() => vote(1)} type="button">↑</button> : null}
    <span className="min-w-8 border-x px-2 py-1.5 text-center text-sm font-medium">{currentScore}</span>
    {signedIn ? <button aria-label="Vote not helpful" aria-pressed={currentVote === -1} className={`px-2 py-1.5 text-sm ${currentVote === -1 ? "bg-destructive/10 text-destructive" : "text-primary hover:bg-muted"}`} disabled={pending} onClick={() => vote(-1)} type="button">↓</button> : null}
    {message ? <span aria-live="polite" className="sr-only">{message}</span> : null}
  </div>;
}
