"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePagePermission } from "@/modules/auth/access";
import { createSectionLink, removeSectionLink, updateSectionLink } from "@/modules/legal/amendments";
import { createEditorNote, deleteEditorNote, publishEditorNote, updateEditorNote } from "@/modules/legal/editor-notes";
import { bulkPublishDrafts, createChapter, createLaw, createSection, deleteEmptyChapter, deleteLawInstrument, deleteWorkingDraft, ensureEditableDraft, permanentlyDeleteSection, publishDraft, saveDraft, updateChapter, updateLaw, updateSection } from "@/modules/legal/content";
import { LegalContentDeletionError, PermanentSectionDeletionError } from "@/modules/legal/content-deletion-policy";
import { InstrumentDeletionError } from "@/modules/legal/instrument-deletion-policy";
import {
  parseSectionPosition,
  type SectionPlacement,
} from "@/modules/legal/section-repositioning";
import { createUrlSlug, isValidUrlSlug } from "@/modules/legal/slugs";

const uuid = z.string().uuid();
const instrumentFields = z.object({
  title: z.string().trim().min(2).max(500),
  shortTitle: z.string().trim().max(500).optional(),
  slug: z.string().optional(),
  instrumentType: z.enum(["ACT", "REGULATION", "RULE", "DIRECTIVE"]).default("ACT"),
  instrumentYear: z.string().trim().max(32).optional(),
  provisionLabel: z.string().trim().min(2).max(64).default("Section"),
  legalFamilyId: z.string().uuid().optional().or(z.literal("")),
});

function resolveInstrumentSlug(title: string, suppliedSlug?: string) {
  const slug = createUrlSlug(suppliedSlug?.trim() || title);
  return slug && slug.length <= 255 && isValidUrlSlug(slug) ? slug : null;
}

function instrumentActionErrorCode(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  if (/Confirm the published URL change/i.test(message)) {
    return "published-slug-confirmation";
  }
  if (/URL slug|duplicate|ER_DUP_ENTRY/i.test(message)) return "duplicate-slug";
  return "instrument-save-failed";
}

function logAdminActionFailure(operation: string, error: unknown) {
  console.error(`Administrative ${operation} failed.`, error);
}

export async function createLawAction(formData: FormData) {
  const principal = await requirePagePermission("laws:manage");
  const parsed = instrumentFields.safeParse(Object.fromEntries(formData));
  const slug = parsed.success
    ? resolveInstrumentSlug(parsed.data.title, parsed.data.slug)
    : null;
  if (!parsed.success || !slug) redirect("/admin/laws/new?error=invalid-slug");

  let lawId: string;
  try {
    const law = await createLaw({
      ...parsed.data,
      slug,
      legalFamilyId: parsed.data.legalFamilyId || undefined,
      userId: principal.id,
    });
    lawId = law.id;
  } catch (error) {
    logAdminActionFailure("instrument creation", error);
    redirect(`/admin/laws/new?error=${instrumentActionErrorCode(error)}`);
  }
  revalidatePath("/admin/laws");
  redirect(`/admin/laws/${lawId}`);
}

export async function updateLawAction(formData: FormData) {
  const principal = await requirePagePermission("laws:manage");
  const parsed = instrumentFields
    .extend({
      id: uuid,
      confirmPublishedSlugChange: z.literal("true").optional(),
    })
    .safeParse(Object.fromEntries(formData));
  const slug = parsed.success
    ? resolveInstrumentSlug(parsed.data.title, parsed.data.slug)
    : null;
  if (!parsed.success || !slug) {
    redirect(`/admin/laws/${formData.get("id")}?error=invalid-slug`);
  }

  try {
    const { confirmPublishedSlugChange, ...data } = parsed.data;
    await updateLaw({
      ...data,
      slug,
      legalFamilyId: data.legalFamilyId || undefined,
      userId: principal.id,
      confirmPublishedSlugChange: confirmPublishedSlugChange === "true",
    });
  } catch (error) {
    logAdminActionFailure("instrument update", error);
    redirect(
      `/admin/laws/${parsed.data.id}?error=${instrumentActionErrorCode(error)}`,
    );
  }
  revalidatePath(`/admin/laws/${parsed.data.id}`);
  revalidatePath("/admin/laws");
  revalidatePath("/laws", "layout");
  redirect(`/admin/laws/${parsed.data.id}?message=instrument-saved`);
}
export async function chapterAction(formData: FormData) {
  const principal = await requirePagePermission("laws:manage");
  const data = z
    .object({
      lawId: uuid,
      id: uuid.optional(),
      chapterNumber: z.string().trim().min(1, "Chapter number is required."),
      title: z.string().trim().min(1, "Chapter title is required."),
      sortOrder: z.coerce.number().int().min(0),
    })
    .parse(Object.fromEntries(formData));

  try {
    if (data.id) {
      await updateChapter({ ...data, id: data.id, userId: principal.id });
    } else {
      await createChapter({ ...data, userId: principal.id });
    }
  } catch (error) {
    logAdminActionFailure(data.id ? "chapter update" : "chapter creation", error);
    redirect(
      `/admin/laws/${data.lawId}?error=${data.id ? "chapter-update-failed" : "chapter-create-failed"}`,
    );
  }

  revalidatePath(`/admin/laws/${data.lawId}`);
  redirect(`/admin/laws/${data.lawId}?message=chapter-saved`);
}

export async function deleteSectionAction(formData: FormData) {
  const principal = await requirePagePermission("laws:manage");
  const parsed = z.object({
    lawId: uuid,
    sectionId: uuid,
    deletionReason: z.string().trim().max(500).optional(),
    publishedDeletionConfirmation: z.string().optional(),
  }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/admin/laws?error=section-delete-failed");

  try {
    await permanentlyDeleteSection({
      ...parsed.data,
      actor: { permissions: principal.permissions, roles: principal.roles },
      userId: principal.id,
    });
  } catch (error) {
    logAdminActionFailure("section deletion", error);
    const errorCode = error instanceof LegalContentDeletionError || error instanceof PermanentSectionDeletionError
      ? error.code
      : "section-delete-failed";
    redirect(`/admin/laws/${parsed.data.lawId}?error=${errorCode}`);
  }

  revalidatePath(`/admin/laws/${parsed.data.lawId}`);
  revalidatePath("/laws", "layout");
  redirect(`/admin/laws/${parsed.data.lawId}?message=section-deleted`);
}

export async function deleteChapterAction(formData: FormData) {
  const principal = await requirePagePermission("laws:manage");
  const parsed = z.object({ lawId: uuid, chapterId: uuid }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/admin/laws?error=chapter-delete-failed");

  try {
    await deleteEmptyChapter({ ...parsed.data, userId: principal.id });
  } catch (error) {
    logAdminActionFailure("chapter deletion", error);
    const errorCode = error instanceof LegalContentDeletionError
      ? error.code
      : "chapter-delete-failed";
    redirect(`/admin/laws/${parsed.data.lawId}?error=${errorCode}`);
  }

  revalidatePath(`/admin/laws/${parsed.data.lawId}`);
  revalidatePath("/laws", "layout");
  redirect(`/admin/laws/${parsed.data.lawId}?message=chapter-deleted`);
}
export async function createSectionAction(formData: FormData) { const p=await requirePagePermission("laws:manage"); const d=z.object({lawId:uuid,chapterId:uuid,sectionNumber:z.string().trim().min(1),title:z.string().trim().min(1),sortOrder:z.coerce.number().int().min(0)}).parse(Object.fromEntries(formData)); try { const section=await createSection({...d,userId:p.id}); redirect(`/admin/laws/${d.lawId}?section=${section.id}`); } catch (error) { logAdminActionFailure("section creation", error); redirect(`/admin/laws/${d.lawId}?error=section-create-failed`); } }
export async function updateSectionAction(formData: FormData) {
  const principal = await requirePagePermission("laws:manage");
  const parsed = z
    .object({
      lawId: uuid,
      id: uuid,
      sectionNumber: z
        .string()
        .trim()
        .min(1, "Section number is required."),
      title: z.string().trim().min(1, "Section title is required."),
      position: z.string(),
    })
    .safeParse(Object.fromEntries(formData));

  if (!parsed.success) {
    const lawId = formData.get("lawId");
    const sectionId = formData.get("id");
    const target =
      typeof lawId === "string" && typeof sectionId === "string"
        ? `/admin/laws/${lawId}?section=${sectionId}`
        : "/admin/laws?";
    redirect(`${target}&error=section-update-failed`);
  }

  let placement: SectionPlacement;
  try {
    placement = parseSectionPosition(parsed.data.position);
  } catch (error) {
    logAdminActionFailure("section position validation", error);
    redirect(`/admin/laws/${parsed.data.lawId}?section=${parsed.data.id}&error=invalid-section-position`);
  }

  try {
    await updateSection({
      id: parsed.data.id,
      lawId: parsed.data.lawId,
      sectionNumber: parsed.data.sectionNumber,
      title: parsed.data.title,
      placement,
      changedByUserId: principal.id,
    });
  } catch (error) {
    logAdminActionFailure("section update", error);
    redirect(`/admin/laws/${parsed.data.lawId}?section=${parsed.data.id}&error=section-update-failed`);
  }

  revalidatePath(`/admin/laws/${parsed.data.lawId}`);
  revalidatePath("/laws", "layout");
  redirect(
    `/admin/laws/${parsed.data.lawId}?section=${parsed.data.id}&message=section-saved`,
  );
}
export async function bulkPublishDraftsAction(formData: FormData) { const p=await requirePagePermission("laws:publish"); const d=z.object({lawId:uuid,sectionIds:z.array(uuid).min(1,"Select at least one draft section.")}).safeParse({ lawId: formData.get("lawId"), sectionIds: formData.getAll("sectionIds") }); if (!d.success) redirect(`/admin/laws/${formData.get("lawId")}?error=bulk-publication-failed`); try { const result=await bulkPublishDrafts({...d.data,userId:p.id}); revalidatePath(`/admin/laws/${d.data.lawId}`); revalidatePath("/laws", "layout"); redirect(`/admin/laws/${d.data.lawId}?message=bulk-published-${result.published}-${result.skipped}`); } catch (error) { logAdminActionFailure("bulk publication", error); redirect(`/admin/laws/${d.data.lawId}?error=bulk-publication-failed`); } }
export async function saveDraftAction(formData: FormData) { const p=await requirePagePermission("laws:manage"); const d=z.object({lawId:uuid,sectionId:uuid,contentJson:z.string().min(1),expectedUpdatedAt:z.string().optional()}).parse(Object.fromEntries(formData)); try { await saveDraft({lawId:d.lawId,sectionId:d.sectionId,contentJson:JSON.parse(d.contentJson),expectedUpdatedAt:d.expectedUpdatedAt,userId:p.id}); } catch (error) { logAdminActionFailure("draft save", error); redirect(`/admin/laws/${d.lawId}?section=${d.sectionId}&error=draft-save-failed`); } revalidatePath(`/admin/laws/${d.lawId}`); redirect(`/admin/laws/${d.lawId}?section=${d.sectionId}&message=draft-saved`); }
export async function deleteWorkingDraftAction(formData: FormData) { await requirePagePermission("laws:manage"); const d=z.object({lawId:uuid,sectionId:uuid}).parse(Object.fromEntries(formData)); try { await deleteWorkingDraft(d); } catch (error) { logAdminActionFailure("draft deletion", error); redirect(`/admin/laws/${d.lawId}?section=${d.sectionId}&error=draft-delete-failed`); } revalidatePath(`/admin/laws/${d.lawId}`); redirect(`/admin/laws/${d.lawId}?section=${d.sectionId}&message=draft-deleted`); }
export async function startEditingAction(formData: FormData) { const p=await requirePagePermission("laws:manage"); const d=z.object({lawId:uuid,sectionId:uuid}).parse(Object.fromEntries(formData)); try { await ensureEditableDraft(d.sectionId,p.id); } catch (error) { logAdminActionFailure("start editing", error); redirect(`/admin/laws/${d.lawId}?section=${d.sectionId}&error=edit-start-failed`); } revalidatePath(`/admin/laws/${d.lawId}`); redirect(`/admin/laws/${d.lawId}?section=${d.sectionId}`); }
export async function publishDraftAction(formData: FormData) { const p=await requirePagePermission("laws:publish"); const d=z.object({lawId:uuid,sectionId:uuid,revisionId:uuid,changeNote:z.string().trim().max(500).optional(),correctionNote:z.string().trim().max(500).optional()}).parse(Object.fromEntries(formData)); try { await publishDraft({...d,userId:p.id}); } catch (error) { logAdminActionFailure("publication", error); redirect(`/admin/laws/${d.lawId}?section=${d.sectionId}&error=publication-failed`); } revalidatePath(`/admin/laws/${d.lawId}`); revalidatePath("/laws", "layout"); redirect(`/admin/laws/${d.lawId}?section=${d.sectionId}&message=published`); }
export async function createSectionLinkAction(formData: FormData) { const p=await requirePagePermission("section-links:manage"); const d=z.object({lawId:uuid,sourceSectionId:uuid,targetSectionId:uuid,linkText:z.string().trim().max(300),editorDescription:z.string().trim().max(1000).optional()}).parse(Object.fromEntries(formData)); try { await createSectionLink({...d,userId:p.id}); } catch (error) { logAdminActionFailure("related provision creation", error); redirect(`/admin/laws/${d.lawId}?section=${d.sourceSectionId}&error=section-link-create-failed`); } revalidatePath(`/admin/laws/${d.lawId}`); revalidatePath("/laws", "layout"); redirect(`/admin/laws/${d.lawId}?section=${d.sourceSectionId}&message=link-saved`); }
export async function removeSectionLinkAction(formData: FormData) { await requirePagePermission("section-links:manage"); const d=z.object({lawId:uuid,sourceSectionId:uuid,linkId:uuid}).parse(Object.fromEntries(formData)); try { await removeSectionLink(d.linkId,d.sourceSectionId); } catch (error) { logAdminActionFailure("related provision deletion", error); redirect(`/admin/laws/${d.lawId}?section=${d.sourceSectionId}&error=section-link-delete-failed`); } revalidatePath(`/admin/laws/${d.lawId}`); revalidatePath("/laws", "layout"); redirect(`/admin/laws/${d.lawId}?section=${d.sourceSectionId}&message=link-removed`); }
export async function updateSectionLinkAction(formData: FormData) { await requirePagePermission("section-links:manage"); const d=z.object({lawId:uuid,sourceSectionId:uuid,linkId:uuid,linkText:z.string().trim().max(300),editorDescription:z.string().trim().max(1000).optional()}).parse(Object.fromEntries(formData)); try { await updateSectionLink({id:d.linkId,sourceSectionId:d.sourceSectionId,linkText:d.linkText,editorDescription:d.editorDescription}); } catch (error) { logAdminActionFailure("related provision update", error); redirect(`/admin/laws/${d.lawId}?section=${d.sourceSectionId}&editLink=${d.linkId}&error=section-link-update-failed`); } revalidatePath(`/admin/laws/${d.lawId}`); revalidatePath("/laws", "layout"); redirect(`/admin/laws/${d.lawId}?section=${d.sourceSectionId}&message=link-saved`); }
function parseEditorNoteContent(value: string) { try { const content = JSON.parse(value) as { type?: string; content?: unknown[] }; if (content.type !== "doc" || !Array.isArray(content.content) || !content.content.length) throw new Error(); return content; } catch { throw new Error("Editor’s Note content is required."); } }
export async function createEditorNoteAction(formData: FormData) { const p=await requirePagePermission("editor-notes:manage"); const d=z.object({lawId:uuid,sectionId:uuid,revisionId:z.preprocess((value)=>value || undefined,uuid.optional()),title:z.string().trim().max(200).optional(),contentJson:z.string().min(1)}).parse(Object.fromEntries(formData)); const note=await createEditorNote({lawId:d.lawId,sectionId:d.sectionId,sectionRevisionId:d.revisionId, title:d.title,contentJson:parseEditorNoteContent(d.contentJson),userId:p.id}); revalidatePath(`/admin/laws/${d.lawId}`); redirect(`/admin/laws/${d.lawId}?section=${d.sectionId}&note=${note.id}`); }
export async function publishEditorNoteAction(formData: FormData) { const p=await requirePagePermission("editor-notes:manage"); const d=z.object({lawId:uuid,sectionId:uuid,noteId:uuid}).parse(Object.fromEntries(formData)); await publishEditorNote(d.noteId,p.id); revalidatePath(`/admin/laws/${d.lawId}`); revalidatePath("/laws","layout"); redirect(`/admin/laws/${d.lawId}?section=${d.sectionId}&message=note-published`); }
export async function updateEditorNoteAction(formData: FormData) { const p=await requirePagePermission("editor-notes:manage"); const d=z.object({lawId:uuid,sectionId:uuid,noteId:uuid,title:z.string().trim().max(200).optional(),contentJson:z.string().min(1)}).parse(Object.fromEntries(formData)); await updateEditorNote(d.noteId,p.id,{title:d.title,contentJson:parseEditorNoteContent(d.contentJson)}); revalidatePath(`/admin/laws/${d.lawId}`); revalidatePath("/laws","layout"); redirect(`/admin/laws/${d.lawId}?section=${d.sectionId}&message=note-saved`); }
export async function deleteEditorNoteAction(formData: FormData) { await requirePagePermission("editor-notes:manage"); const d=z.object({lawId:uuid,sectionId:uuid,noteId:uuid}).parse(Object.fromEntries(formData)); await deleteEditorNote(d.noteId); revalidatePath(`/admin/laws/${d.lawId}`); revalidatePath("/laws","layout"); redirect(`/admin/laws/${d.lawId}?section=${d.sectionId}`); }

export async function deleteLawAction(formData: FormData) {
  const principal = await requirePagePermission("laws:manage");
  const data = z
    .object({
      lawId: uuid,
      publishedDeletionConfirmation: z.string().max(16).optional(),
    })
    .safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/admin/laws?error=invalid-instrument");

  try {
    await deleteLawInstrument({
      lawId: data.data.lawId,
      actor: principal,
      publishedDeletionConfirmation: data.data.publishedDeletionConfirmation,
    });
  } catch (error) {
    logAdminActionFailure("instrument deletion", error);
    const code = error instanceof InstrumentDeletionError
      ? error.code
      : "delete-failed";
    redirect(`/admin/laws?error=${code}`);
  }

  revalidatePath("/admin/laws");
  revalidatePath("/laws", "layout");
  redirect("/admin/laws?message=instrument-deleted");
}
