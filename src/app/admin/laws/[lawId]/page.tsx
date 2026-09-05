import Link from "next/link";
import { notFound } from "next/navigation";

import { Container } from "@/components/layout/container";
import { DraftEditor } from "@/components/legal/draft-editor";
import { PublishButton } from "@/components/legal/publish-button";
import { requirePagePermission } from "@/modules/auth/access";
import { listLinkableSections, listSectionLinks } from "@/modules/legal/amendments";
import { listEditorNotes } from "@/modules/legal/editor-notes";
import { listLegalFamilies } from "@/modules/legal/families";
import {
  emptyDocument,
  getAdministrativeRevisions,
  getCurrentPublishedRevision,
  getDraft,
  getLawWorkspace,
} from "@/modules/legal/content";

import {
  chapterAction,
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
} from "../actions";

export default async function LawPage({
  params,
  searchParams,
}: PageProps<"/admin/laws/[lawId]">) {
  const principal = await requirePagePermission("laws:manage");
  const { lawId } = await params;
  const query = await searchParams;
  const [data, families] = await Promise.all([getLawWorkspace(lawId), listLegalFamilies()]);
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
  const revisions = selected ? await getAdministrativeRevisions(selected.id) : [];
  const editorNotes = selected ? await listEditorNotes(selected.id) : [];
  const [sectionLinks, linkTargets] = selected && principal.permissions.includes("section-links:manage")
    ? await Promise.all([listSectionLinks(selected.id), listLinkableSections(selected.id)])
    : [[], []];
  const notice =
    query.message === "published"
      ? "Revision published successfully."
      : query.message === "draft-saved"
        ? "Draft saved successfully."
        : query.message === "link-saved"
          ? "Related provision added."
          : query.message === "link-removed"
            ? "Related provision removed."
            : typeof query.error === "string"
              ? query.error
              : null;

  return (
    <main className="py-8">
      <Container>
        <Link className="text-sm text-primary" href="/admin/laws">
          ← Acts
        </Link>
        <h1 className="mt-2 text-3xl font-semibold">{data.law.title}</h1>
        {notice ? (
          <p className="mt-3 text-sm text-destructive" role="alert">
            {notice}
          </p>
        ) : null}

        <details className="mt-5 rounded-xl border bg-card p-4">
          <summary className="cursor-pointer font-medium">Instrument details</summary>
          <form action={updateLawAction} className="mt-4 grid gap-3 sm:grid-cols-2">
            <input name="id" type="hidden" value={data.law.id} />
            <label className="grid gap-1 text-sm">Title<input className="border p-2" defaultValue={data.law.title} name="title" required /></label>
            <label className="grid gap-1 text-sm">Short title<input className="border p-2" defaultValue={data.law.shortTitle || ""} name="shortTitle" /></label>
            <label className="grid gap-1 text-sm">Instrument type<select className="border p-2" defaultValue={data.law.instrumentType} name="instrumentType"><option value="ACT">Act</option><option value="REGULATION">Regulation</option><option value="RULE">Rule</option><option value="DIRECTIVE">Directive</option></select></label>
            <label className="grid gap-1 text-sm">Instrument year<input className="border p-2" defaultValue={data.law.instrumentYear || ""} name="instrumentYear" /></label>
            <label className="grid gap-1 text-sm">Legal family<select className="border p-2" defaultValue={data.law.legalFamilyId || ""} name="legalFamilyId"><option value="">Standalone instrument</option>{families.map((family) => <option key={family.id} value={family.id}>{family.title}</option>)}</select></label>
            <label className="grid gap-1 text-sm">Provision label<input className="border p-2" defaultValue={data.law.provisionLabel} name="provisionLabel" required /></label>
            <label className="grid gap-1 text-sm sm:col-span-2">URL slug<input className="w-full border p-2" defaultValue={data.law.slug} name="slug" required /></label>
            <button className="w-fit rounded border px-3 py-2 text-primary">Save instrument details</button>
          </form>
        </details>

        <div className="mt-8 grid gap-6 lg:grid-cols-[.8fr_1.2fr]">
          <aside className="space-y-4 rounded-xl border bg-card p-4">
            <h2 className="font-semibold">Structure</h2>
            {data.chapters.map((chapter) => (
              <div className="border-t pt-3" key={chapter.id}>
                <b>
                  {chapter.chapterNumber ? `Chapter ${chapter.chapterNumber} — ` : ""}
                  {chapter.title || "Untitled chapter"}
                </b>
                {chapter.sections.map((section) => (
                  <Link
                    className="mt-2 block text-sm hover:text-primary"
                    href={`/admin/laws/${lawId}?section=${section.id}`}
                    key={section.id}
                  >
                    Section {section.sectionNumber} — {section.title}{" "}
                    <span className="text-muted-foreground">
                      {section.currentPublishedRevisionId
                        ? section.hasDraft
                          ? "Published + Draft"
                          : "Published"
                        : "Draft"}
                    </span>
                  </Link>
                ))}
                <form action={createSectionAction} className="mt-3 grid gap-2">
                  <input name="lawId" type="hidden" value={lawId} />
                  <input name="chapterId" type="hidden" value={chapter.id} />
                  <input className="border p-1" name="sectionNumber" placeholder="Section number" required />
                  <input className="border p-1" name="title" placeholder="Section title" required />
                  <input className="border p-1" defaultValue={chapter.sections.length + 1} name="sortOrder" type="number" />
                  <button className="text-left text-sm text-primary">+ Add section</button>
                </form>
              </div>
            ))}
            <form action={chapterAction} className="grid gap-2 border-t pt-4">
              <input name="lawId" type="hidden" value={lawId} />
              <input className="border p-1" name="chapterNumber" placeholder="Chapter number" />
              <input className="border p-1" name="title" placeholder="Chapter title" />
              <input className="border p-1" defaultValue={data.chapters.length + 1} name="sortOrder" type="number" />
              <button className="text-left text-sm text-primary">+ Add chapter</button>
            </form>
          </aside>

          <section className="rounded-xl border bg-card p-5">
            {selected ? (
              <>
                <h2 className="text-xl font-semibold">Section {selected.sectionNumber} — {selected.title}</h2>
                <details className="mt-3 rounded border p-3 text-sm">
                  <summary className="cursor-pointer font-medium">Administrative revision history</summary>
                  <ul className="mt-3 space-y-2">
                    {revisions.map((revision) => (
                      <li key={revision.id}>
                        Revision {revision.revisionNumber} — {revision.revisionReason === "INITIAL" ? "Initial publication" : revision.revisionReason === "LEGAL_CHANGE" ? "Legal change" : revision.revisionReason === "CORRECTION" ? "Correction" : "Legacy record — review classification"}
                      </li>
                    ))}
                  </ul>
                </details>
                {principal.permissions.includes("section-links:manage") ? (
                  <details className="mt-3 rounded border p-3 text-sm">
                    <summary className="cursor-pointer font-medium">Related provisions</summary>
                    <form action={createSectionLinkAction} className="mt-3 grid gap-2">
                      <input name="lawId" type="hidden" value={lawId} />
                      <input name="sourceSectionId" type="hidden" value={selected.id} />
                      <label className="grid gap-1">Target section
                        <select className="border p-2" defaultValue="" name="targetSectionId" required>
                          <option disabled value="">Choose a section</option>
                          {linkTargets.map(({ section, law }) => <option key={section.id} value={section.id}>{law.title} — Section {section.sectionNumber}: {section.title}</option>)}
                        </select>
                      </label>
                      <label className="grid gap-1">Link text (optional)
                        <input className="border p-2" maxLength={300} name="linkText" placeholder={`Section ${selected.sectionNumber} — ${selected.title}`} />
                      </label>
                      <label className="grid gap-1">Relationship
                        <select className="border p-2" name="relationshipType"><option value="RELATED">Related</option><option value="SEE_ALSO">See also</option><option value="REFERS_TO">Refers to</option><option value="PRESCRIBED_BY">Prescribed by</option><option value="IMPLEMENTED_BY">Implemented by</option><option value="SUBJECT_TO">Subject to</option></select>
                      </label>
                      <label className="grid gap-1">Editor&apos;s description (optional)<textarea className="border p-2" maxLength={1000} name="editorDescription" /></label>
                      <input name="displayOrder" type="hidden" value={sectionLinks.length} />
                      <button className="w-fit rounded border px-3 py-2 text-primary">Add related provision</button>
                    </form>
                    {sectionLinks.length ? <ul className="mt-4 space-y-2 border-t pt-3">{sectionLinks.map(({ link, target, targetLaw }, index) => <li className="rounded border p-3" key={link.id}><form action={updateSectionLinkAction} className="grid gap-2"><input name="lawId" type="hidden" value={lawId} /><input name="sourceSectionId" type="hidden" value={selected.id} /><input name="linkId" type="hidden" value={link.id} /><p className="text-sm text-muted-foreground">Target: {targetLaw.title} — {targetLaw.provisionLabel} {target.sectionNumber}: {target.title}</p><input className="border p-2" defaultValue={link.linkText} name="linkText" required/><select className="border p-2" defaultValue={link.relationshipType} name="relationshipType"><option value="RELATED">Related</option><option value="SEE_ALSO">See also</option><option value="REFERS_TO">Refers to</option><option value="REFERRED_BY">Referred by</option><option value="PRESCRIBED_BY">Prescribed by</option><option value="IMPLEMENTED_BY">Implemented by</option><option value="SUBJECT_TO">Subject to</option></select><textarea className="border p-2" defaultValue={link.editorDescription || ""} name="editorDescription" placeholder="Editor's description"/><label className="text-sm">Display order<input className="ml-2 w-16 border p-1" defaultValue={link.displayOrder ?? index} min="0" name="displayOrder" type="number"/></label><div className="flex gap-3"><button className="text-primary">Save link</button><button className="text-destructive" formAction={removeSectionLinkAction}>Remove</button></div></form></li>)}</ul> : null}
                  </details>
                ) : null}
                {principal.permissions.includes("editor-notes:manage") ? <details className="mt-3 rounded border p-3 text-sm"><summary className="cursor-pointer font-medium">Editor&apos;s Notes</summary><form action={createEditorNoteAction} className="mt-3 grid gap-2"><input name="lawId" type="hidden" value={lawId}/><input name="sectionId" type="hidden" value={selected.id}/><input name="revisionId" type="hidden" value={current?.id || ""}/><input className="border p-2" name="title" placeholder="Note title (optional)"/><DraftEditor content={emptyDocument}/><button className="w-fit rounded border px-3 py-2 text-primary">Create draft Editor&apos;s Note</button></form>{editorNotes.length ? <div className="mt-4 space-y-3 border-t pt-3">{editorNotes.map((note)=><form action={updateEditorNoteAction} className="grid gap-2 rounded border p-3" key={note.id}><input name="lawId" type="hidden" value={lawId}/><input name="sectionId" type="hidden" value={selected.id}/><input name="noteId" type="hidden" value={note.id}/><input className="border p-2" defaultValue={note.title || ""} name="title"/><DraftEditor content={note.contentJson as typeof emptyDocument}/><div className="flex gap-3"><button className="text-primary">Save note</button>{note.status === "DRAFT" ? <button className="text-primary" formAction={publishEditorNoteAction}>Publish</button> : null}<button className="text-destructive" formAction={deleteEditorNoteAction}>Delete</button></div></form>)}</div> : null}</details> : null}
                {draft ? (
                  <>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Working Draft: Revision {draft.revisionNumber}
                      {current ? ` · Current Published: Revision ${current.revisionNumber}` : " · Draft only"}
                    </p>
                    <form action={saveDraftAction} className="mt-5">
                      <input name="lawId" type="hidden" value={lawId} />
                      <input name="sectionId" type="hidden" value={selected.id} />
                      <input name="expectedUpdatedAt" type="hidden" value={draft.updatedAt.toISOString()} />
                      <DraftEditor content={draft.contentJson ?? emptyDocument} />
                      <button className="mt-4 rounded bg-primary px-4 py-2 text-primary-foreground">Save Draft</button>
                    </form>
                    {principal.permissions.includes("laws:publish") ? (
                      <form action={publishDraftAction} className="mt-4 border-t pt-4">
                        <input name="lawId" type="hidden" value={lawId} />
                        <input name="sectionId" type="hidden" value={selected.id} />
                        <input name="revisionId" type="hidden" value={draft.id} />
                        {current ? (
                          <fieldset className="grid gap-2">
                            <legend className="text-sm font-medium">Reason for this revision</legend>
                            <label className="text-sm"><input defaultChecked name="revisionReason" type="radio" value="LEGAL_CHANGE" /> Legal amendment</label>
                            <label className="text-sm"><input name="revisionReason" type="radio" value="CORRECTION" /> Correction only</label>
                            <label className="text-sm">Correction note (internal only)<input className="mt-1 w-full border p-2" maxLength={500} name="correctionNote" /></label>
                          </fieldset>
                        ) : null}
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
                      <button className="rounded bg-primary px-4 py-2 text-primary-foreground">Start a new draft</button>
                    </form>
                  </>
                ) : <p className="mt-2 text-sm text-destructive">This section has no editable or published revision.</p>}
              </>
            ) : <p className="text-muted-foreground">Choose a section to start or continue a draft.</p>}
          </section>
        </div>
      </Container>
    </main>
  );
}
