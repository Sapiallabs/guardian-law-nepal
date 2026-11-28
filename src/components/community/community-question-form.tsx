"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useEffect } from "react";

import { createCommunityQuestionAction } from "@/app/community/actions";
import type { CommunityCitationTarget } from "@/modules/community/community";
import { initialCommunityQuestionActionState } from "@/modules/community/question-action-state";

import { CommunityComposer } from "./community-composer";

export function CommunityQuestionForm({
  citationTargets,
  initialCitationIds = [],
}: {
  citationTargets: CommunityCitationTarget[];
  initialCitationIds?: string[];
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState(
    createCommunityQuestionAction,
    initialCommunityQuestionActionState,
  );

  useEffect(() => {
    if (state.status !== "success" || !state.questionHref) return;
    const timeout = window.setTimeout(() => router.push(`${state.questionHref}?message=question-posted`), 350);
    return () => window.clearTimeout(timeout);
  }, [router, state.questionHref, state.status]);

  return (
    <form action={formAction} className="mt-8 space-y-4">
      <div>
        <p className="mb-1 text-sm font-medium">Your question</p>
        <CommunityComposer citationTargets={citationTargets} editorLabel="Your question" initialCitationIds={initialCitationIds} />
      </div>
      <button
        className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:cursor-not-allowed disabled:opacity-70"
        disabled={pending || state.status === "success"}
        type="submit"
      >
        {pending ? "Posting question…" : "Post Question"}
      </button>
      {state.status === "error" ? <p className="text-sm text-destructive" role="alert">{state.message}</p> : null}
      {state.status === "success" ? <p className="text-sm text-primary" role="status">{state.message} {state.questionHref ? <Link className="underline" href={`${state.questionHref}?message=question-posted`}>Open it now.</Link> : null}</p> : null}
      <p className="text-sm text-muted-foreground">Community posts are public. Do not include confidential client facts, personal data, attachments, screenshots, or files.</p>
      <Link className="inline-block rounded border px-4 py-2 text-sm font-medium text-primary" href="/community">Cancel</Link>
    </form>
  );
}
