import type { ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";

import {
  createCommunityAnswerAction,
  createCommunityReplyAction,
  removeCommunityContentAction,
  reportCommunityContentAction,
  updateCommunityAnswerAction,
  updateCommunityQuestionAction,
  updateCommunityReplyAction,
} from "@/app/community/actions";
import { CommunityComposer } from "@/components/community/community-composer";
import { CommunityContent } from "@/components/community/community-content";
import { CommunityCitationFooter } from "@/components/community/community-citations";
import { CommunityComments, CommunityResponseVote, QuestionActionToolbar } from "@/components/community/community-interactions";
import { CommunityViewRecorder } from "@/components/community/community-view-recorder";
import { ProfessionalBadge } from "@/components/community/professional-badge";
import { Container } from "@/components/layout/container";
import { getCurrentPrincipal } from "@/modules/auth/access";
import { getCommunityQuestion, listCommunityCategories, listCommunityCitationTargets } from "@/modules/community/community";

type TargetType = "ANSWER" | "QUESTION" | "REPLY";

function answerOrder(value: string | string[] | undefined) {
  return value === "newest" || value === "oldest" || value === "helpful" ? value : "helpful";
}

function citationTargetIds(citations: readonly { kind: string; referenceDocumentId: string | null; sectionId: string | null }[]) {
  return citations.map((citation) => citation.kind === "SECTION" ? citation.sectionId : citation.referenceDocumentId).filter((id): id is string => Boolean(id));
}

function PostMenu({
  children,
  isOwner,
  principalId,
  returnTo,
  targetId,
  targetType,
}: {
  children?: ReactNode;
  isOwner: boolean;
  principalId?: string;
  returnTo: string;
  targetId: string;
  targetType: TargetType;
}) {
  if (!principalId) return null;
  return <details className="relative shrink-0">
    <summary aria-label="Post options" className="cursor-pointer list-none rounded-md border px-2 py-1 text-sm font-semibold text-primary hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">•••</summary>
    <div className="absolute right-0 z-30 mt-2 w-64 rounded-lg border bg-popover p-3 shadow-lg">
      {isOwner ? children : null}
      <form action={reportCommunityContentAction} className={isOwner ? "mt-3 border-t pt-3" : ""}>
        <input name="returnTo" type="hidden" value={returnTo} /><input name="targetId" type="hidden" value={targetId} /><input name="targetType" type="hidden" value={targetType} /><input name="reason" type="hidden" value="OTHER" />
        <button className="text-sm font-medium text-primary hover:underline" type="submit">Report this {targetType.toLowerCase()}</button>
      </form>
      {isOwner ? <form action={removeCommunityContentAction} className="mt-3 border-t pt-3"><input name="returnTo" type="hidden" value={returnTo} /><input name="targetId" type="hidden" value={targetId} /><input name="targetType" type="hidden" value={targetType} /><button className="text-sm font-medium text-destructive hover:underline" type="submit">Delete my {targetType.toLowerCase()}</button></form> : null}
    </div>
  </details>;
}

export default async function CommunityQuestionPage({ params, searchParams }: PageProps<"/community/questions/[question]">) {
  const [{ question: reference }, query] = await Promise.all([params, searchParams]);
  const principal = await getCurrentPrincipal();
  const question = await getCommunityQuestion(reference, principal?.id);
  if (!question) notFound();

  const sort = answerOrder(query.sort);
  const [citationTargets, categories] = principal ? await Promise.all([listCommunityCitationTargets(), listCommunityCategories()]) : [[], []];
  const returnTo = `/community/questions/${question.slug}`;
  const answers = [...question.answers].sort((left, right) => {
    if (sort === "newest") return right.createdAt.getTime() - left.createdAt.getTime();
    if (sort === "oldest") return left.createdAt.getTime() - right.createdAt.getTime();
    return right.helpfulCount - left.helpfulCount || left.createdAt.getTime() - right.createdAt.getTime();
  });

  return <main className="py-7 sm:py-10"><Container className="max-w-5xl">
    <CommunityViewRecorder questionId={question.id} />
    <Link className="inline-flex rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href="/community">← Back to Community</Link>
    {query.message === "question-posted" ? <p className="mt-4 rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-primary" role="status">Your question was posted successfully.</p> : null}

    <article className="mt-5 rounded-xl border bg-card p-5 shadow-sm sm:p-7">
      <div className="flex items-start justify-between gap-4"><div className="min-w-0"><span className="inline-flex rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary">{question.categoryName}</span><h1 className="mt-3 break-words text-2xl font-semibold leading-tight sm:text-3xl">{question.title}</h1></div><PostMenu isOwner={principal?.id === question.authorId} principalId={principal?.id} returnTo={returnTo} targetId={question.id} targetType="QUESTION"><details><summary className="cursor-pointer text-sm font-medium text-primary">Edit question</summary><form action={updateCommunityQuestionAction} className="mt-3 space-y-3"><input name="questionId" type="hidden" value={question.id} /><input name="returnTo" type="hidden" value={returnTo} /><label className="block text-xs font-medium">Title<input className="mt-1 w-full rounded border bg-background px-2 py-1.5 text-sm" defaultValue={question.title} name="title" required /></label><label className="block text-xs font-medium">Category<select className="mt-1 w-full rounded border bg-background px-2 py-1.5 text-sm" defaultValue={question.categoryId ?? ""} name="categoryId"><option value="">General discussion</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label><label className="block text-xs font-medium">Tags<input className="mt-1 w-full rounded border bg-background px-2 py-1.5 text-sm" defaultValue={question.tags.map((tag) => tag.name).join(", ")} name="tags" /></label><CommunityComposer citationTargets={citationTargets} initialCitationIds={citationTargetIds(question.citations)} initialContent={question.bodyJson as never} editorLabel="Edit your question" /><button className="rounded bg-primary px-3 py-2 text-sm font-medium text-primary-foreground" type="submit">Save question</button></form></details></PostMenu></div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-y py-4"><ProfessionalBadge expertise={question.expertise} image={question.authorImage} name={question.authorName} profession={question.authorProfession} userId={question.authorId} verified={question.authorVerified} /><p className="text-xs text-muted-foreground">Asked {question.createdAt.toLocaleDateString()} · {question.viewCount} views · Last activity {question.lastActivityAt.toLocaleDateString()}</p></div>
      <div className="community-prose mt-5"><CommunityContent content={question.bodyJson} /></div>
      <QuestionActionToolbar citations={question.citations} followed={question.followed} liked={question.likedByViewer} likeCount={question.likeCount} questionId={question.id} signedIn={Boolean(principal)} />
      {question.tags.length ? <div className="mt-4 flex flex-wrap gap-2" aria-label="Question tags">{question.tags.map((tag) => <span className="rounded-full bg-muted px-2.5 py-1 text-xs" key={tag.id}>{tag.name}</span>)}</div> : null}
      <div id="community-comments"><CommunityComments comments={question.comments} questionId={question.id} signedIn={Boolean(principal)} /></div>
    </article>

    {principal ? <section aria-labelledby="write-answer-heading" className="mt-8 rounded-xl border bg-card p-5 shadow-sm sm:p-6"><p className="text-sm text-muted-foreground">Add a considered response</p><h2 className="text-xl font-semibold" id="write-answer-heading">Write an answer</h2><form action={createCommunityAnswerAction} className="mt-4 space-y-4"><input name="questionId" type="hidden" value={question.id} /><input name="returnTo" type="hidden" value={returnTo} /><CommunityComposer citationTargets={citationTargets} editorLabel="Write your answer" /><button className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground" type="submit">Post answer</button></form></section> : <section className="mt-8 rounded-xl border bg-muted/30 p-6"><h2 className="font-semibold">Have a professional perspective?</h2><p className="mt-1 text-sm text-muted-foreground">Sign in to contribute an answer, cite law, vote, or comment.</p><Link className="mt-3 inline-block text-sm font-medium text-primary underline-offset-4 hover:underline" href="/login">Sign in to participate</Link></section>}

    <section aria-labelledby="answers-heading" className="mt-8"><div className="flex flex-wrap items-end justify-between gap-4"><div><p className="text-sm text-muted-foreground">Community responses</p><h2 className="text-xl font-semibold" id="answers-heading">{question.responseCount} response{question.responseCount === 1 ? "" : "s"}</h2></div><nav aria-label="Answer order" className="flex rounded-lg border p-1 text-sm">{(["helpful", "newest", "oldest"] as const).map((option) => <Link aria-current={sort === option ? "page" : undefined} className={`rounded px-2.5 py-1.5 ${sort === option ? "bg-muted font-medium text-foreground" : "text-primary hover:bg-muted"}`} href={`${returnTo}?sort=${option}`} key={option}>{option === "helpful" ? "Most helpful" : option[0].toUpperCase() + option.slice(1)}</Link>)}</nav></div>
      <div className="mt-4 space-y-4">{answers.map((answer) => <article className="rounded-xl border bg-card p-5 shadow-sm sm:p-6" key={answer.id}><div className="flex flex-wrap items-start justify-between gap-3"><ProfessionalBadge expertise={answer.expertise} image={answer.authorImage} name={answer.authorName} profession={answer.authorProfession} userId={answer.authorId} verified={answer.authorVerified} /><div className="flex items-center gap-3"><p className="text-xs text-muted-foreground">Answered {answer.createdAt.toLocaleDateString()}</p><PostMenu isOwner={principal?.id === answer.authorId} principalId={principal?.id} returnTo={returnTo} targetId={answer.id} targetType="ANSWER"><details><summary className="cursor-pointer text-sm font-medium text-primary">Edit answer</summary><form action={updateCommunityAnswerAction} className="mt-3 space-y-3"><input name="answerId" type="hidden" value={answer.id} /><input name="returnTo" type="hidden" value={returnTo} /><CommunityComposer citationTargets={citationTargets} initialCitationIds={citationTargetIds(answer.citations)} initialContent={answer.bodyJson as never} editorLabel="Edit your answer" /><button className="rounded bg-primary px-3 py-2 text-sm font-medium text-primary-foreground" type="submit">Save answer</button></form></details></PostMenu></div></div><div className="community-prose mt-4"><CommunityContent content={answer.bodyJson} /></div>
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t pt-3"><CommunityResponseVote score={answer.helpfulCount} signedIn={Boolean(principal)} targetId={answer.id} targetType="ANSWER" viewerVote={answer.viewerVote as -1 | 0 | 1} /><CommunityCitationFooter citations={answer.citations} compact /><a className="rounded-full border border-primary/40 px-3 py-1.5 text-sm font-medium text-primary hover:bg-primary/5" href={`#comments-${answer.id}`}>Comments {answer.comments.length}</a><span className="rounded-full border border-primary/40 px-3 py-1.5 text-sm font-medium text-primary">Replies {answer.replies.length}</span></div>
        {answer.replies.length ? <details className="mt-5 border-l-2 border-primary/20 pl-4 sm:pl-5"><summary className="cursor-pointer text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Replies ({answer.replies.length})</summary><div className="mt-3 space-y-3" aria-label="Replies to this answer">{answer.replies.map((reply) => <article className="rounded-lg bg-muted/35 p-3.5" key={reply.id}><div className="flex flex-wrap items-start justify-between gap-3"><ProfessionalBadge compact expertise={reply.expertise} image={reply.authorImage} name={reply.authorName} profession={null} userId={reply.authorId} verified={false} /><div className="flex items-center gap-2"><p className="text-xs text-muted-foreground">{reply.createdAt.toLocaleDateString()}</p><PostMenu isOwner={principal?.id === reply.authorId} principalId={principal?.id} returnTo={returnTo} targetId={reply.id} targetType="REPLY"><details><summary className="cursor-pointer text-sm font-medium text-primary">Edit reply</summary><form action={updateCommunityReplyAction} className="mt-3 space-y-3"><input name="replyId" type="hidden" value={reply.id} /><input name="returnTo" type="hidden" value={returnTo} /><CommunityComposer citationTargets={citationTargets} initialCitationIds={citationTargetIds(reply.citations)} initialContent={reply.bodyJson as never} editorLabel="Edit your reply" /><button className="rounded bg-primary px-3 py-2 text-sm font-medium text-primary-foreground" type="submit">Save reply</button></form></details></PostMenu></div></div><div className="community-prose mt-3 text-sm"><CommunityContent content={reply.bodyJson} /></div><div className="mt-3 flex flex-wrap gap-2"><CommunityResponseVote score={reply.score} signedIn={Boolean(principal)} targetId={reply.id} targetType="REPLY" viewerVote={reply.viewerVote} /><CommunityCitationFooter citations={reply.citations} compact /></div></article>)}</div></details> : null}
        {principal ? <details className="mt-5 rounded-lg border border-dashed p-3"><summary className="cursor-pointer text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Write a reply</summary><form action={createCommunityReplyAction} className="mt-3 space-y-3"><input name="answerId" type="hidden" value={answer.id} /><input name="returnTo" type="hidden" value={returnTo} /><input name="replyToUserId" type="hidden" value={answer.authorId} /><CommunityComposer citationTargets={citationTargets} editorLabel={`Reply to ${answer.authorName}`} /><button className="rounded border px-3 py-2 text-sm font-medium text-primary hover:bg-muted" type="submit">Post reply</button></form></details> : null}
        <div id={`comments-${answer.id}`}><CommunityComments answerId={answer.id} comments={answer.comments} signedIn={Boolean(principal)} /></div>
      </article>)}</div>
    </section>
  </Container></main>;
}
