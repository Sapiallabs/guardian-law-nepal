import Link from "next/link";
import { notFound } from "next/navigation";

import { Container } from "@/components/layout/container";
import { PageHeader } from "@/components/layout/page-header";
import { ApplyLinksPanel } from "@/components/legal/apply-links-panel";
import {
  DeleteChapterButton,
  DeleteDraftButton,
  DeleteSectionButton,
} from "@/components/legal/delete-legal-content-button";
import { saveDraftActionClassName } from "@/components/legal/draft-action-styles";
import { DraftEditor } from "@/components/legal/draft-editor";
import { LegalInstrumentForm } from "@/components/legal/instrument-form";
import { PublishButton } from "@/components/legal/publish-button";
import { SectionAdminPanels } from "@/components/legal/section-admin-panels";
import { requirePagePermission } from "@/modules/auth/access";
import { ROLE_KEYS } from "@/modules/auth/rbac";
import { listLinkableSections, listSectionLinks } from "@/modules/legal/amendments";
import { listEditorNotes } from "@/modules/legal/editor-notes";
import { getAdminLawActionErrorMessage } from "@/modules/legal/admin-action-errors";
import { listLegalFamilies } from "@/modules/legal/families";
import {
  emptyDocument,
  getAdministrativeRevisions,
  getCurrentPublishedRevision,
  getDraft,
  getSectionDeletionImpact,
  getLawWorkspace,
  hasPublishedLawContent,
} from "@/modules/legal/content";

import {
  chapterAction,
  bulkPublishDraftsAction,
  deleteChapterAction,
  deleteWorkingDraftAction,
  deleteSectionAction,
  createSectionAction,
  createSectionLinkAction,
  createEditorNoteAction,
  publishEditorNoteAction,
  updateEditorNoteAction,
  updateLawAction,
  deleteEditorNoteAction,
  publishDraftAction,
  removeSectionLinkAction,
  updateSectionLinkAction,
  saveDraftAction,
  startEditingAction,
  updateSectionAction,
} from "../actions";

function SectionStatusBadges({
  hasDraft,
  isPublished,
}: {
  hasDraft: boolean;
  isPublished: boolean;
}) {
  return (
    <span className="flex flex-wrap items-center gap-1" aria-label="Section status">
      {isPublished ? (
        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-xs font-medium text-primary">
          Published
        </span>
      ) : null}
      {hasDraft ? (
        <span className="rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">
          Draft
        </span>
      ) : null}
    </span>
  );
}

export default async function LawPage({
  params,
  searchParams,
}: PageProps<"/admin/laws/[lawId]">) {
  const principal = await requirePagePermission("laws:manage");
  const { lawId } = await params;
  const query = await searchParams;
  const [data, families, hasPublishedLegalText] = await Promise.all([getLawWorkspace(lawId), listLegalFamilies(), hasPublishedLawContent(lawId)]);
  if (!data) notFound();

  const selected =
    typeof query.section === "string"
      ? data.chapters
          .flatMap((chapter) => chapter.sections)
          .find((section) => section.id === query.section)
      : undefined;
  const draft = selected ? await getDraft(selected.id) : null;
  const current = selected
    ? await getCurrentPublishedRevision(selected.id)
    : null;
  const sectionDeletionImpact = selected
    ? await getSectionDeletionImpact({ lawId, sectionId: selected.id })
    : null;
  const revisions = selected ? await getAdministrativeRevisions(selected.id) : [];
  const editorNotes = selected ? await listEditorNotes(selected.id) : [];
  const [sectionLinks, linkTargets] = selected && principal.permissions.includes("section-links:manage")
    ? await Promise.all([listSectionLinks(selected.id), listLinkableSections(selected.id)])
    : [[], []];
  const availableLinkTargets = linkTargets.filter(
    ({ section }) => !sectionLinks.some((link) => link.target.id === section.id),
  );
  const editLinkId = typeof query.editLink === "string" ? query.editLink : undefined;
  const bulkMessage = typeof query.message === "string" && /^bulk-published-\d+-\d+$/.test(query.message)
    ? (() => { const [, , published, skipped] = query.message.split("-"); return `Bulk publication complete: ${published} published, ${skipped} skipped.`; })()
    : null;
  const errorNotice = getAdminLawActionErrorMessage(query.error);
  const messageNotices: Record<string, string> = {
    "chapter-deleted": "Chapter deleted.",
    "chapter-saved": "Chapter saved.",
    "draft-deleted": "Working draft deleted. The current published revision remains unchanged.",
    "draft-saved": "Draft saved successfully.",
    "instrument-saved": "Instrument details saved.",
    "link-removed": "Related provision removed.",
    "link-saved": "Related provision added.",
    published: "Revision published successfully.",
    "section-deleted": "Section deleted.",
    "section-saved": "Section saved.",
  };
  const notice =
    typeof query.message === "string" && messageNotices[query.message]
      ? messageNotices[query.message]
      : bulkMessage ?? errorNotice;

  const adminPanels = [
    {
      content: (
        <ul className="space-y-2">
          {revisions.map((revision) => (
            <li key={revision.id}>
              Revision {revision.revisionNumber} — {revision.revisionReason === "INITIAL" ? "Initial publication" : revision.revisionReason === "LEGAL_CHANGE" ? "Legal change" : revision.revisionReason === "CORRECTION" ? "Correction" : "Legacy record — review classification"}
            </li>
          ))}
        </ul>
      ),
      id: "revision-history",
      label: "Revision History",
    },
    ...(selected && principal.permissions.includes("section-links:manage")
      ? [{
          content: <ApplyLinksPanel createAction={createSectionLinkAction} editLinkId={editLinkId} lawId={lawId} links={sectionLinks} removeAction={removeSectionLinkAction} sectionId={selected.id} targets={availableLinkTargets} updateAction={updateSectionLinkAction} />,
          id: "apply-links",
          label: "Apply links",
        }]
      : []),
    ...(principal.permissions.includes("editor-notes:manage") && selected
      ? [{
          content: <><form action={createEditorNoteAction} className="grid gap-2"><input name="lawId" type="hidden" value={lawId}/><input name="sectionId" type="hidden" value={selected.id}/><input name="revisionId" type="hidden" value={current?.id || ""}/><input className="border p-2" name="title" placeholder="Note title (optional)"/><DraftEditor content={emptyDocument}/><button className="w-fit rounded border px-3 py-2 text-primary">Create draft Editor&apos;s Note</button></form>{editorNotes.length ? <div className="mt-4 space-y-3 border-t pt-3">{editorNotes.map((note)=><form action={updateEditorNoteAction} className="grid gap-2 rounded border p-3" key={note.id}><input name="lawId" type="hidden" value={lawId}/><input name="sectionId" type="hidden" value={selected.id}/><input name="noteId" type="hidden" value={note.id}/><input className="border p-2" defaultValue={note.title || ""} name="title"/><DraftEditor content={note.contentJson as typeof emptyDocument}/><div className="flex gap-3"><button className="text-primary">Save note</button>{note.status === "DRAFT" ? <button className="text-primary" formAction={publishEditorNoteAction}>Publish</button> : null}<button className="text-destructive" formAction={deleteEditorNoteAction}>Delete</button></div></form>)}</div> : null}</>,
          id: "editor-notes",
          label: "Editor’s Notes",
        }]
      : []),
  ];

  return (
    <main className="py-10 sm:py-12">
      <Container>
        <Link className="text-sm text-primary" href="/admin/laws">
          ← Acts
        </Link>
        <PageHeader
          className="mt-2"
          description="Manage the instrument structure and draft legal text."
          title={data.law.title}
        />
        {notice ? (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {notice}
          </p>
        ) : null}

        <details className="mt-5 rounded-xl border bg-card p-4">
          <summary className="cursor-pointer font-medium">Instrument details</summary>
          <div className="mt-4"><LegalInstrumentForm action={updateLawAction} families={families} initialValues={data.law} isPublished={hasPublishedLegalText} submitLabel="Save instrument details" /></div>
        </details>

        <div className="mt-8 grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
          <aside className="space-y-4 rounded-xl border bg-card p-4">
            <h2 className="font-semibold">Structure</h2>
            {principal.permissions.includes("laws:publish") ? (
              <details className="rounded border p-3 text-sm">
                <summary className="cursor-pointer font-medium">Bulk publish draft sections</summary>
                <form action={bulkPublishDraftsAction} className="mt-3 grid gap-2">
                  <input name="lawId" type="hidden" value={lawId} />
                  {data.chapters.flatMap((chapter) => chapter.sections).filter((section) => section.hasDraft).map((section) => (
                    <label className="flex gap-2" key={section.id}><input defaultChecked name="sectionIds" type="checkbox" value={section.id} /> <span>Section {section.sectionNumber} — {section.title}</span></label>
                  ))}
                  {data.chapters.flatMap((chapter) => chapter.sections).some((section) => section.hasDraft) ? <button className="w-fit rounded border px-3 py-2 text-primary">Publish selected drafts</button> : <p className="text-muted-foreground">No eligible draft sections.</p>}
                </form>
              </details>
            ) : null}
            {data.chapters.map((chapter) => (
              <div className="border-t pt-3" key={chapter.id}>
                <div className="flex items-center justify-between gap-2"><b>{chapter.chapterNumber ? `Chapter ${chapter.chapterNumber} — ` : ""}{chapter.title || "Untitled chapter"}</b><div className="flex items-center gap-1"><details><summary className="cursor-pointer text-sm text-primary">Edit</summary><form action={chapterAction} className="mt-2 grid gap-2 rounded border p-2"><input name="lawId" type="hidden" value={lawId} /><input name="id" type="hidden" value={chapter.id} /><label className="grid gap-1 text-sm">Chapter number<input className="border p-1" defaultValue={chapter.chapterNumber || ""} name="chapterNumber" required /></label><label className="grid gap-1 text-sm">Chapter title<input className="border p-1" defaultValue={chapter.title || ""} name="title" required /></label><input name="sortOrder" type="hidden" value={chapter.sortOrder} /><button className="text-left text-sm text-primary">Save</button></form></details><DeleteChapterButton action={deleteChapterAction} chapterId={chapter.id} chapterNumber={chapter.chapterNumber || "this"} lawId={lawId} /></div></div>
                {chapter.sections.map((section) => (
                  <div className="mt-2 flex items-start justify-between gap-2 text-sm" key={section.id}>
                    <Link
                      className={`flex min-w-0 flex-1 flex-wrap items-center gap-x-1.5 gap-y-1 rounded-md px-1 py-1 transition-colors hover:bg-muted hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        selected?.id === section.id ? "bg-muted text-primary" : ""
                      }`}
                      href={`/admin/laws/${lawId}?section=${section.id}`}
                    >
                      <span>Section {section.sectionNumber} — {section.title}</span>
                      <SectionStatusBadges
                        hasDraft={section.hasDraft}
                        isPublished={Boolean(section.currentPublishedRevisionId)}
                      />
                    </Link>
                    <div className="flex items-center gap-1"><details><summary className="cursor-pointer text-primary">Edit</summary><form action={updateSectionAction} className="mt-2 grid gap-2 rounded border p-2"><input name="lawId" type="hidden" value={lawId}/><input name="id" type="hidden" value={section.id}/><label className="grid gap-1">Section number<input className="border p-1" defaultValue={section.sectionNumber} name="sectionNumber" required /></label><label className="grid gap-1">Section title<input className="border p-1" defaultValue={section.title} name="title" required /></label><label className="grid gap-1">Position in chapter<select className="border p-1" defaultValue="KEEP" name="position"><option value="KEEP">Keep current position</option><option value="BEGINNING">At beginning</option>{chapter.sections.filter((candidate) => candidate.id !== section.id).flatMap((candidate) => [<option key={`before-${candidate.id}`} value={`BEFORE:${candidate.id}`}>Before Section {candidate.sectionNumber} — {candidate.title}</option>, <option key={`after-${candidate.id}`} value={`AFTER:${candidate.id}`}>After Section {candidate.sectionNumber} — {candidate.title}</option>])}<option value="END">At end</option></select></label><button className="text-left text-primary">Save</button></form></details>{!section.currentPublishedRevisionId || principal.roles.includes(ROLE_KEYS.superAdmin) ? <DeleteSectionButton action={deleteSectionAction} hasPublishedHistory={Boolean(section.currentPublishedRevisionId)} impact={section.id === selected?.id ? sectionDeletionImpact : null} lawId={lawId} sectionId={section.id} sectionNumber={section.sectionNumber} sectionTitle={section.title} /> : null}</div>
                  </div>
                ))}
                <details className="mt-3"><summary className="cursor-pointer text-sm text-primary">+ Add section</summary><form action={createSectionAction} className="mt-2 grid gap-2">
                  <input name="lawId" type="hidden" value={lawId} />
                  <input name="chapterId" type="hidden" value={chapter.id} />
                  <input className="border p-1" name="sectionNumber" placeholder="Section number" required />
                  <input className="border p-1" name="title" placeholder="Section title" required />
                  <input className="border p-1" defaultValue={chapter.sections.length + 1} name="sortOrder" type="number" />
                  <button className="text-left text-sm text-primary">Add section</button>
                </form></details>
              </div>
            ))}
            <details className="border-t pt-4"><summary className="cursor-pointer text-sm text-primary">+ Add chapter</summary><form action={chapterAction} className="mt-2 grid gap-2">
              <input name="lawId" type="hidden" value={lawId} />
              <input className="border p-1" name="chapterNumber" placeholder="Chapter number" />
              <input className="border p-1" name="title" placeholder="Chapter title" />
              <input className="border p-1" defaultValue={data.chapters.length + 1} name="sortOrder" type="number" />
              <button className="text-left text-sm text-primary">Add chapter</button>
            </form></details>
          </aside>

          <section className="rounded-xl border bg-card p-5">
            {selected ? (
              <>
                <h2 className="text-xl font-semibold">Section {selected.sectionNumber} — {selected.title}</h2>
                <SectionAdminPanels
                  defaultOpenPanel={editLinkId ? "apply-links" : undefined}
                  key={`${selected.id}:${editLinkId ?? ""}`}
                  panels={adminPanels}
                />
                {draft ? (
                  <>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Working Draft: Revision {draft.revisionNumber}
                      {current ? ` · Current Published: Revision ${current.revisionNumber}` : " · Draft only"}
                    </p>
                    <form action={saveDraftAction} className="mt-5" id={`save-draft-${draft.id}`}>
                      <input name="lawId" type="hidden" value={lawId} />
                      <input name="sectionId" type="hidden" value={selected.id} />
                      <input name="expectedUpdatedAt" type="hidden" value={draft.updatedAt.toISOString()} />
                      <DraftEditor
                        content={draft.contentJson ?? emptyDocument}
                        sectionId={selected.id}
                        showBlockTypeSelector={false}
                      />
                    </form>
                    <div className="mt-4 flex flex-wrap gap-3">
                      <button className={saveDraftActionClassName} form={`save-draft-${draft.id}`}>Save Draft</button>
                      <DeleteDraftButton action={deleteWorkingDraftAction} lawId={lawId} sectionId={selected.id} />
                    </div>
                    {principal.permissions.includes("laws:publish") ? (
                      <form action={publishDraftAction} className="mt-4 border-t pt-4">
                        <input name="lawId" type="hidden" value={lawId} />
                        <input name="sectionId" type="hidden" value={selected.id} />
                        <input name="revisionId" type="hidden" value={draft.id} />
                        {current ? <label className="block text-sm">Correction note (internal only)<input className="mt-1 w-full border p-2" maxLength={500} name="correctionNote" /></label> : null}
                        <label className="mt-3 block text-sm">Optional publication note<input className="mt-1 w-full border p-2" maxLength={500} name="changeNote" /></label>
                        <PublishButton />
                        <p className="mt-2 text-xs text-muted-foreground">Publishing makes this revision immutable and current.</p>
                      </form>
                    ) : null}
                  </>
                ) : current ? (
                  <>
                    <p className="mt-2 text-sm text-muted-foreground">Currently Published: Revision {current.revisionNumber}. This legal text is immutable.</p>
                    <form action={startEditingAction} className="mt-5">
                      <input name="lawId" type="hidden" value={lawId} />
                      <input name="sectionId" type="hidden" value={selected.id} />
                      <button className="rounded bg-primary px-4 py-2 text-primary-foreground">Edit</button>
                    </form>
                  </>
                ) : (
                  <>
                    <p className="mt-2 text-sm text-muted-foreground">This section has no working draft or published revision yet.</p>
                    <form action={startEditingAction} className="mt-5">
                      <input name="lawId" type="hidden" value={lawId} />
                      <input name="sectionId" type="hidden" value={selected.id} />
                      <button className={saveDraftActionClassName}>Create Draft</button>
                    </form>
                  </>
                )}
              </>
            ) : <p className="text-muted-foreground">Choose a section to start or continue a draft.</p>}
          </section>
        </div>
      </Container>
    </main>
  );
}
