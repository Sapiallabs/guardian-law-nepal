import Link from "next/link";
import { notFound } from "next/navigation";

import { toggleBookmarkAction } from "@/app/laws/actions";
import { InteractiveReader } from "@/components/legal/interactive-reader";
import { ReaderContent } from "@/components/legal/reader-content";
import { PreviousAnnotationsNotice } from "@/components/legal/previous-annotations-notice";
import { RelatedProvisionsPanel } from "@/components/legal/related-provisions-panel";
import { RelatedCommunityPanel } from "@/components/legal/related-community-panel";
import { getCurrentPrincipal } from "@/modules/auth/access";
import { listCommunityQuestionsForSection } from "@/modules/community/community";
import { getSectionAmendmentReferences, listPublishedSectionLinks } from "@/modules/legal/amendments";
import { listPublishedEditorNotes } from "@/modules/legal/editor-notes";
import { getPreviousPublishedRevision, getPublishedSection } from "@/modules/legal/reader";
import {
  clearReaderSearchHref,
  type ReaderSearchContext,
} from "@/modules/legal/reader-search";
import { parsePublishedLawSearchQuery } from "@/modules/legal/search-query";
import {
  getUserAnnotationsForRevision,
  getUserPreviousAnnotationsForSection,
  isBookmarked,
  recordRecentView,
} from "@/modules/legal/workspace";

export default async function SectionPage({
  params,
  searchParams,
}: PageProps<"/laws/[lawSlug]/sections/[sectionId]">) {
  const principal = await getCurrentPrincipal();
  const { lawSlug, sectionId } = await params;
  const query = await searchParams;
  const rawSearch = getSearchParameter(query.search);
  const parsedSearch = parsePublishedLawSearchQuery(rawSearch);
  const searchContext: ReaderSearchContext | undefined = parsedSearch
    ? {
        exactPhrase: Boolean(parsedSearch.exactPhrase),
        query: rawSearch,
        terms: parsedSearch.terms,
      }
    : undefined;
  const queryParameters = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (typeof value === "string") queryParameters.append(key, value);
    else if (Array.isArray(value)) {
      for (const item of value) queryParameters.append(key, item);
    }
  }
  const clearSearchHref = searchContext
    ? clearReaderSearchHref(
        `/laws/${lawSlug}/sections/${sectionId}`,
        queryParameters,
      )
    : undefined;
  const data = await getPublishedSection(lawSlug, sectionId);
  if (!data) notFound();

  if (principal) await recordRecentView(principal.id, data.section.id, data.revision.id);
  const [annotations, bookmarked, links, amendmentReferences, previousRevision, editorNotes, previousAnnotations, communityQuestions] = await Promise.all([
    principal ? getUserAnnotationsForRevision(principal.id, data.revision.id) : Promise.resolve([]),
    principal ? isBookmarked(principal.id, data.section.id) : Promise.resolve(false),
    listPublishedSectionLinks(sectionId),
    getSectionAmendmentReferences(data.law.id, sectionId, data.revision.id),
    data.section.status === "REPEALED" ? getPreviousPublishedRevision(sectionId, data.revision.id) : Promise.resolve(null),
    listPublishedEditorNotes(sectionId, data.revision.id),
    principal ? getUserPreviousAnnotationsForSection(principal.id, sectionId, data.revision.id) : Promise.resolve([]),
    listCommunityQuestionsForSection(sectionId),
  ]);
  const returnTo = `/laws/${lawSlug}/sections/${sectionId}`;
  const repealReference = amendmentReferences.find((reference) => reference.action.actionType === "REPEAL") || amendmentReferences[0];

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            {data.chapter.chapterNumber
              ? `Chapter ${data.chapter.chapterNumber}`
              : data.chapter.title}
          </p>
          <h1 className="mt-1 text-3xl font-semibold">
            {data.law.provisionLabel} {data.section.sectionNumber.replace(/^section\s*/i, "")} — {data.section.title}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {data.section.status === "REPEALED" ? "REPEALED" : "ACTIVE"}
          </p>
        </div>
        {principal ? <form action={toggleBookmarkAction}>
          <input name="sectionId" type="hidden" value={sectionId} />
          <input name="returnTo" type="hidden" value={returnTo} />
          <button className="rounded border px-3 py-2 text-sm">
            {bookmarked ? "Remove bookmark" : "Bookmark"}
          </button>
        </form> : <Link className="rounded border px-3 py-2 text-sm text-primary" href="/login">Sign in for bookmarks & notes</Link>}
      </div>

      <div className="reader-content-layout mt-8" data-reader-columns>
        <div className="min-w-0">
          {previousAnnotations.length ? <PreviousAnnotationsNotice annotationCount={previousAnnotations.length} currentRevisionId={data.revision.id} reviewHref={`${returnTo}/revisions/${previousAnnotations[0].revisionId}`} sectionId={sectionId} /> : null}
          {data.section.status === "REPEALED" ? <section className="rounded-xl border border-destructive/30 bg-card p-5 sm:p-7"><p className="text-sm font-semibold text-destructive">REPEALED</p><h2 className="mt-2 text-xl font-semibold">This section is not current law.</h2><p className="mt-2 text-muted-foreground">{repealReference ? `This section was repealed by ${repealReference.amendment.shortDisplayTitle || repealReference.amendment.title}${repealReference.amendment.amendmentYear ? `, ${repealReference.amendment.amendmentYear}` : ""}.` : "This section was repealed by a published legal amendment."}{repealReference?.amendment.effectiveDate ? ` Effective from: ${repealReference.amendment.effectiveDate.toLocaleDateString()}.` : ""}</p><div className="mt-5 flex flex-wrap gap-3">{previousRevision ? <Link className="rounded border px-3 py-2 text-primary" href={`${returnTo}/revisions/${previousRevision.id}`}>View previous text</Link> : null}</div></section> : principal ? <InteractiveReader
          annotations={annotations.map((annotation) => ({
            id: annotation.id,
            selectedText: annotation.selectedText,
            anchor: annotation.anchor as { start: number; end: number },
            comments: annotation.comments.map((comment) => ({ id: comment.id, commentContent: comment.commentContent })),
          }))}
          content={data.revision.contentJson}
          clearSearchHref={clearSearchHref}
          revisionId={data.revision.id}
          searchContext={searchContext}
          sectionId={sectionId}
          sectionLabel={data.section.sectionNumber.replace(/^section\s*/i, "")}
          /> : <ReaderContent annotations={[]} content={data.revision.contentJson} sectionId={sectionId} />}
        </div>
        <aside className="law-reader-sidebar rounded-xl border bg-card p-5 xl:sticky xl:top-20 xl:self-start">
          <RelatedProvisionsPanel links={links} />
          <RelatedCommunityPanel questions={communityQuestions} sectionId={sectionId} />
        </aside>
      </div>
      <section className="mt-8 rounded-xl border border-primary/20 bg-primary/5 p-5">
        <h2 className="font-semibold">Editor&apos;s Notes</h2>
        {editorNotes.length ? <div className="mt-3 space-y-4">{editorNotes.map((note) => <article key={note.id}><h3 className="font-medium">{note.title || "Editor’s Note"}</h3><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{note.contentText}</p><p className="mt-2 text-xs text-muted-foreground">Updated {note.updatedAt.toLocaleDateString()}</p></article>)}</div> : <p className="mt-2 text-sm text-muted-foreground">No Editor&apos;s Notes for this provision.</p>}
      </section>
    </>
  );
}

function getSearchParameter(value: string | string[] | undefined) {
  return typeof value === "string" ? value.trim() : "";
}
