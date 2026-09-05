import Link from "next/link";
import { notFound } from "next/navigation";

import { toggleBookmarkAction } from "@/app/laws/actions";
import { InteractiveReader } from "@/components/legal/interactive-reader";
import { AmendmentCitation } from "@/components/legal/amendment-citation";
import { requirePagePermission } from "@/modules/auth/access";
import { getSectionAmendmentReferences, listSectionLinks } from "@/modules/legal/amendments";
import { listPublishedEditorNotes } from "@/modules/legal/editor-notes";
import { getPreviousPublishedRevision, getPublishedHistory, getPublishedSection } from "@/modules/legal/reader";
import { readerChangeSummary } from "@/modules/legal/revision-classification";
import {
  getUserAnnotationsForRevision,
  isBookmarked,
  recordRecentView,
} from "@/modules/legal/workspace";

export default async function SectionPage({
  params,
}: PageProps<"/laws/[lawSlug]/sections/[sectionId]">) {
  const principal = await requirePagePermission("law:read-published");
  const { lawSlug, sectionId } = await params;
  const data = await getPublishedSection(lawSlug, sectionId);
  if (!data) notFound();

  await recordRecentView(principal.id, data.section.id, data.revision.id);
  const [annotations, bookmarked, links, legalHistory, amendmentReferences, previousRevision, editorNotes] = await Promise.all([
    getUserAnnotationsForRevision(principal.id, data.revision.id),
    isBookmarked(principal.id, data.section.id),
    listSectionLinks(sectionId),
    getPublishedHistory(lawSlug, sectionId),
    getSectionAmendmentReferences(data.law.id, sectionId, data.revision.id),
    data.section.status === "REPEALED" ? getPreviousPublishedRevision(sectionId, data.revision.id) : Promise.resolve(null),
    listPublishedEditorNotes(sectionId, data.revision.id),
  ]);
  const returnTo = `/laws/${lawSlug}/sections/${sectionId}`;
  const changes = legalHistory?.revisions ?? [];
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
            {data.law.provisionLabel} {data.section.sectionNumber.replace(/^section\s*/i, "")} — {data.section.title}{amendmentReferences.map((reference) => <AmendmentCitation amendmentId={reference.amendment.id} key={reference.action.id} lawSlug={lawSlug} particulars={reference.amendment.particulars || reference.amendment.description} serial={reference.serial} shortTitle={reference.amendment.shortDisplayTitle} title={reference.amendment.title} year={reference.amendment.amendmentYear}/>)}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {data.section.status === "REPEALED" ? "REPEALED" : data.revision.revisionNumber === 1 && amendmentReferences.length ? "INSERTED BY AMENDMENT" : "ACTIVE"}
          </p>
          <details className="mt-3 text-sm">
            <summary className="cursor-pointer text-primary">
              {readerChangeSummary(changes.length)}
            </summary>
            {changes.length ? (
              <ul className="mt-2 space-y-1 rounded border bg-card p-3 text-muted-foreground">
                {changes.map((revision) => (
                  <li key={revision.id}>
                    <Link className="text-primary" href={`${returnTo}/revisions/${revision.id}`}>
                      Amendment {revision.amendmentSerial || ""} — {revision.amendmentAction?.amendment.shortDisplayTitle || revision.amendmentAction?.amendment.title || "Legal amendment"}{revision.amendmentAction?.amendment.amendmentYear ? `, ${revision.amendmentAction.amendment.amendmentYear}` : ""}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </details>
        </div>
        <form action={toggleBookmarkAction}>
          <input name="sectionId" type="hidden" value={sectionId} />
          <input name="returnTo" type="hidden" value={returnTo} />
          <button className="rounded border px-3 py-2 text-sm">
            {bookmarked ? "Remove bookmark" : "Bookmark"}
          </button>
        </form>
      </div>

      <div className="mt-8">
        {data.section.status === "REPEALED" ? <section className="rounded-xl border border-destructive/30 bg-card p-5 sm:p-7"><p className="text-sm font-semibold text-destructive">REPEALED</p><h2 className="mt-2 text-xl font-semibold">This section is not current law.</h2><p className="mt-2 text-muted-foreground">{repealReference ? `This section was repealed by ${repealReference.amendment.shortDisplayTitle || repealReference.amendment.title}${repealReference.amendment.amendmentYear ? `, ${repealReference.amendment.amendmentYear}` : ""}.` : "This section was repealed by a published legal amendment."}{repealReference?.amendment.effectiveDate ? ` Effective from: ${repealReference.amendment.effectiveDate.toLocaleDateString()}.` : ""}</p><div className="mt-5 flex flex-wrap gap-3">{previousRevision ? <Link className="rounded border px-3 py-2 text-primary" href={`${returnTo}/revisions/${previousRevision.id}`}>View previous text</Link> : null}{repealReference ? <Link className="rounded bg-primary px-3 py-2 text-primary-foreground" href={`/laws/${lawSlug}/amendments#amendment-${repealReference.amendment.id}`}>View amendment</Link> : null}</div></section> : <InteractiveReader
          annotations={annotations.map((annotation) => ({
            id: annotation.id,
            selectedText: annotation.selectedText,
            anchor: annotation.anchor as { start: number; end: number },
            comments: annotation.comments.map((comment) => ({ id: comment.id, commentContent: comment.commentContent })),
          }))}
          content={data.revision.contentJson}
          revisionId={data.revision.id}
          sectionId={sectionId}
          sectionLabel={data.section.sectionNumber.replace(/^section\s*/i, "")}
        />}
      </div>

      {links.length ? (
        <section className="mt-8 border-t pt-4">
          <h2 className="font-semibold">Related provisions</h2>
          {links.map(({ link, target, targetLaw }) => (
            <Link className="mt-2 block text-primary" href={`/laws/${targetLaw.slug}/sections/${target.id}`} key={link.id}>
              {link.linkText || `${targetLaw.provisionLabel} ${target.sectionNumber} — ${target.title}`}{target.status === "REPEALED" ? " (Repealed)" : ""}
            </Link>
          ))}
        </section>
      ) : null}
      <section className="mt-8 rounded-xl border border-primary/20 bg-primary/5 p-5">
        <h2 className="font-semibold">Editor&apos;s Notes</h2>
        {editorNotes.length ? <div className="mt-3 space-y-4">{editorNotes.map((note) => <article key={note.id}><h3 className="font-medium">{note.title || "Editor’s Note"}</h3><p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-muted-foreground">{note.contentText}</p><p className="mt-2 text-xs text-muted-foreground">Updated {note.updatedAt.toLocaleDateString()}</p></article>)}</div> : <p className="mt-2 text-sm text-muted-foreground">No Editor&apos;s Notes for this provision.</p>}
      </section>
    </>
  );
}
