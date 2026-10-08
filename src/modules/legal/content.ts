import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, isNotNull, ne, or, sql } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { getAffectedRows } from "@/db/write-result";
import {
  amendmentActions,
  amendments,
  annotationComments,
  annotations,
  bookmarks,
  chapters,
  editorNotes,
  laws,
  recentViews,
  sectionReorderAuditEvents,
  sectionLinks,
  sectionRevisions,
  sections,
} from "@/db/schema";
import { emptyDocument, extractPlainText } from "./rich-text";
import {
  getInstrumentDeletionAuthorizationError,
  InstrumentDeletionError,
  type InstrumentDeletionActor,
} from "./instrument-deletion-policy";
import {
  getChapterDeletionBlockReason,
  getPermanentSectionDeletionAuthorizationError,
  getSectionDeletionBlockReason,
  LegalContentDeletionError,
  PermanentSectionDeletionError,
  type PermanentSectionDeletionActor,
} from "./content-deletion-policy";
import { publicationValidationError } from "./publication";
import { resolveRevisionReason, type RevisionReason } from "./revision-classification";
import {
  planSectionOrderNormalization,
  planSectionReposition,
  type SectionPlacement,
  type SectionRepositionPlan,
  validateSectionPlacement,
} from "./section-repositioning";
import { assertSlugIsAvailable } from "./slugs";
export { emptyDocument, extractPlainText } from "./rich-text";

export async function listLaws() {
  const db = getDatabase();
  const [
    lawRows,
    publishedRevisionRows,
    currentPointerRows,
    publishedAmendmentRows,
    publishedNoteRows,
  ] = await Promise.all([
    db.select().from(laws).orderBy(desc(laws.updatedAt), asc(laws.id)),
    db
      .selectDistinct({ lawId: sections.lawId })
      .from(sections)
      .innerJoin(
        sectionRevisions,
        eq(sectionRevisions.sectionId, sections.id),
      )
      .where(eq(sectionRevisions.status, "PUBLISHED")),
    db
      .selectDistinct({ lawId: sections.lawId })
      .from(sections)
      .where(isNotNull(sections.currentPublishedRevisionId)),
    db
      .selectDistinct({ lawId: amendments.lawId })
      .from(amendments)
      .where(eq(amendments.status, "PUBLISHED")),
    db
      .selectDistinct({ lawId: editorNotes.lawId })
      .from(editorNotes)
      .where(eq(editorNotes.status, "PUBLISHED")),
  ]);
  const publishedLawIds = new Set([
    ...publishedRevisionRows.map((row) => row.lawId),
    ...currentPointerRows.map((row) => row.lawId),
    ...publishedAmendmentRows.map((row) => row.lawId),
    ...publishedNoteRows.map((row) => row.lawId),
  ]);

  return lawRows.map((law) => ({
    ...law,
    // `laws.status` is not maintained by the historical revision records in
    // older data, so those child records remain the primary source of truth.
    // A non-draft value is only an additional conservative safeguard.
    hasPublishedHistory:
      law.status !== "DRAFT" || publishedLawIds.has(law.id),
  }));
}

export async function hasPublishedLawContent(lawId: string) {
  const db = getDatabase();
  const [law] = await db
    .select({ status: laws.status })
    .from(laws)
    .where(eq(laws.id, lawId))
    .limit(1);
  if (law?.status === "PUBLISHED") return true;

  const [publishedRevision] = await db
    .select({ id: sectionRevisions.id })
    .from(sectionRevisions)
    .innerJoin(sections, eq(sectionRevisions.sectionId, sections.id))
    .where(
      and(
        eq(sections.lawId, lawId),
        eq(sectionRevisions.status, "PUBLISHED"),
      ),
    )
    .limit(1);
  if (publishedRevision) return true;

  const [publishedAmendment] = await db
    .select({ id: amendments.id })
    .from(amendments)
    .where(and(eq(amendments.lawId, lawId), eq(amendments.status, "PUBLISHED")))
    .limit(1);
  if (publishedAmendment) return true;

  const [publishedNote] = await db
    .select({ id: editorNotes.id })
    .from(editorNotes)
    .where(and(eq(editorNotes.lawId, lawId), eq(editorNotes.status, "PUBLISHED")))
    .limit(1);
  return Boolean(publishedNote);
}

export async function isLawSlugAvailable(slug: string, excludingId?: string) {
  const conditions = excludingId
    ? and(eq(laws.slug, slug), ne(laws.id, excludingId))
    : eq(laws.slug, slug);
  const [existing] = await getDatabase()
    .select({ id: laws.id })
    .from(laws)
    .where(conditions)
    .limit(1);
  return !existing;
}

export async function ensureLawSlugIsAvailable(
  slug: string,
  excludingId?: string,
) {
  assertSlugIsAvailable(
    await isLawSlugAvailable(slug, excludingId),
    "legal instrument",
  );
}

export async function getLawWorkspace(lawId: string) {
  const db = getDatabase();
  const [law] = await db.select().from(laws).where(eq(laws.id, lawId)).limit(1);
  if (!law) return null;
  const chapterRows = await db.select().from(chapters).where(eq(chapters.lawId, lawId)).orderBy(asc(chapters.sortOrder), asc(chapters.createdAt), asc(chapters.id));
  const sectionRows = await db.select().from(sections).where(eq(sections.lawId, lawId)).orderBy(asc(sections.sortOrder), asc(sections.createdAt), asc(sections.id));
  const sectionIds = sectionRows.map((section) => section.id);
  const draftRows = sectionIds.length ? await db.select({ sectionId: sectionRevisions.sectionId }).from(sectionRevisions).where(and(inArray(sectionRevisions.sectionId, sectionIds), eq(sectionRevisions.status, "DRAFT"))) : [];
  const draftSectionIds = new Set(draftRows.map((row) => row.sectionId));
  return { law, chapters: chapterRows.map((chapter) => ({ ...chapter, sections: sectionRows.filter((section) => section.chapterId === chapter.id).map((section) => ({ ...section, hasDraft: draftSectionIds.has(section.id) })) })) };
}

export async function getDraft(sectionId: string) {
  const [draft] = await getDatabase().select().from(sectionRevisions).where(and(eq(sectionRevisions.sectionId, sectionId), eq(sectionRevisions.status, "DRAFT"))).orderBy(desc(sectionRevisions.revisionNumber)).limit(1);
  return draft ?? null;
}

export async function getAdministrativeRevisions(sectionId: string) {
  return getDatabase()
    .select()
    .from(sectionRevisions)
    .where(eq(sectionRevisions.sectionId, sectionId))
    .orderBy(desc(sectionRevisions.revisionNumber));
}

export async function getCurrentPublishedRevision(sectionId: string) {
  const [section] = await getDatabase().select().from(sections).where(eq(sections.id, sectionId)).limit(1);
  if (!section?.currentPublishedRevisionId) return null;
  const [revision] = await getDatabase().select().from(sectionRevisions).where(and(eq(sectionRevisions.id, section.currentPublishedRevisionId), eq(sectionRevisions.sectionId, sectionId), eq(sectionRevisions.status, "PUBLISHED"))).limit(1);
  return revision ?? null;
}

export async function ensureEditableDraft(sectionId: string, userId: string) {
  const db = getDatabase();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select id from sections where id = ${sectionId} for update`);
    const [existing] = await tx.select().from(sectionRevisions).where(and(eq(sectionRevisions.sectionId, sectionId), eq(sectionRevisions.status, "DRAFT"))).orderBy(desc(sectionRevisions.revisionNumber)).limit(1);
    if (existing) return existing;
    const [section] = await tx.select().from(sections).where(eq(sections.id, sectionId)).limit(1);
    if (!section) throw new Error("Section was not found.");
    const [next] = await tx.select({ number: sql<number>`coalesce(max(${sectionRevisions.revisionNumber}), 0)` }).from(sectionRevisions).where(eq(sectionRevisions.sectionId, sectionId));
    if (!section.currentPublishedRevisionId) {
      const draftId = randomUUID();
      await tx.insert(sectionRevisions).values({ id: draftId, sectionId, revisionNumber: next.number + 1, status: "DRAFT", contentJson: emptyDocument, contentText: "", createdBy: userId, updatedBy: userId });
      const [draft] = await tx.select().from(sectionRevisions).where(eq(sectionRevisions.id, draftId)).limit(1);
      if (!draft) throw new Error("Draft revision could not be created.");
      return draft;
    }
    const [published] = await tx.select().from(sectionRevisions).where(and(eq(sectionRevisions.id, section.currentPublishedRevisionId), eq(sectionRevisions.sectionId, sectionId), eq(sectionRevisions.status, "PUBLISHED"))).limit(1);
    if (!published) throw new Error("Current published revision is invalid.");
    const draftId = randomUUID();
    await tx.insert(sectionRevisions).values({ id: draftId, sectionId, revisionNumber: next.number + 1, status: "DRAFT", contentJson: published.contentJson, contentText: published.contentText, changeNote: published.changeNote, createdBy: userId, updatedBy: userId });
    const [draft] = await tx.select().from(sectionRevisions).where(eq(sectionRevisions.id, draftId)).limit(1);
    if (!draft) throw new Error("Draft revision could not be created.");
    return draft;
  });
}

export async function publishDraft(input: { sectionId: string; revisionId: string; userId: string; changeNote?: string; revisionReason?: RevisionReason; correctionNote?: string }) {
  const db = getDatabase();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select id from sections where id = ${input.sectionId} for update`);
    const [section] = await tx.select().from(sections).where(eq(sections.id, input.sectionId)).limit(1);
    const [revision] = await tx.select().from(sectionRevisions).where(and(eq(sectionRevisions.id, input.revisionId), eq(sectionRevisions.sectionId, input.sectionId))).limit(1);
    if (!section) throw new Error("Section was not found.");
    if (!revision) throw new Error("Draft does not belong to this section.");
    const validationError = publicationValidationError({ sectionId: input.sectionId, revisionSectionId: revision.sectionId, status: revision.status, contentJson: revision.contentJson, contentText: revision.contentText });
    if (validationError) throw new Error(validationError);
    const amendmentLink = await tx.select({ id: amendmentActions.id }).from(amendmentActions).where(eq(amendmentActions.resultingRevisionId, revision.id)).limit(1);
    const revisionReason = resolveRevisionReason({
      hasCurrentPublishedRevision: Boolean(section.currentPublishedRevisionId),
      requestedReason: input.revisionReason,
      amendmentLinked: amendmentLink.length > 0,
    });
    if (revisionReason !== "CORRECTION" && input.correctionNote) {
      throw new Error("A correction note can only be saved for a correction-only revision.");
    }
    const now = new Date();
    const published = await tx.update(sectionRevisions).set({ status: "PUBLISHED", publishedBy: input.userId, publishedAt: now, updatedBy: input.userId, updatedAt: now, changeNote: input.changeNote || revision.changeNote, revisionReason, correctionNote: revisionReason === "CORRECTION" ? input.correctionNote || null : null }).where(and(eq(sectionRevisions.id, revision.id), eq(sectionRevisions.status, "DRAFT")));
    if (getAffectedRows(published) !== 1) throw new Error("This draft is no longer available for publication.");
    const updatedSection = await tx.update(sections).set({ currentPublishedRevisionId: revision.id, updatedBy: input.userId, updatedAt: now }).where(eq(sections.id, section.id));
    if (getAffectedRows(updatedSection) !== 1) throw new Error("Section publication state could not be updated.");
    await tx.update(laws).set({ status: "PUBLISHED", updatedBy: input.userId, updatedAt: now }).where(eq(laws.id, section.lawId));
    return revision.id;
  });
}

export async function createLaw(input: { title: string; shortTitle?: string; slug: string; legalFamilyId?: string; instrumentType?: string; instrumentYear?: string; provisionLabel?: string; userId: string }) {
  const db = getDatabase();
  await ensureLawSlugIsAvailable(input.slug);
  const lawId = randomUUID();
  await db.insert(laws).values({ id: lawId, title: input.title, shortTitle: input.shortTitle || null, slug: input.slug, legalFamilyId: input.legalFamilyId || null, instrumentType: input.instrumentType || "ACT", instrumentYear: input.instrumentYear || null, provisionLabel: input.provisionLabel || "Section", createdBy: input.userId, updatedBy: input.userId });
  const [law] = await db.select().from(laws).where(eq(laws.id, lawId)).limit(1);
  if (!law) throw new Error("Law could not be created.");
  return law;
}

export async function updateLaw(input: { id: string; title: string; shortTitle?: string; slug: string; legalFamilyId?: string; instrumentType: string; instrumentYear?: string; provisionLabel: string; userId: string; confirmPublishedSlugChange?: boolean }) {
  const db = getDatabase();
  const [existing] = await db
    .select({ id: laws.id, slug: laws.slug })
    .from(laws)
    .where(eq(laws.id, input.id))
    .limit(1);
  if (!existing) return undefined;
  await ensureLawSlugIsAvailable(input.slug, input.id);
  if (
    existing.slug !== input.slug &&
    await hasPublishedLawContent(input.id) &&
    !input.confirmPublishedSlugChange
  ) {
    throw new Error("Confirm the published URL change before saving a new slug.");
  }
  const updated = await db.update(laws).set({ title: input.title, shortTitle: input.shortTitle || null, slug: input.slug, legalFamilyId: input.legalFamilyId || null, instrumentType: input.instrumentType, instrumentYear: input.instrumentYear || null, provisionLabel: input.provisionLabel, updatedBy: input.userId, updatedAt: new Date() }).where(eq(laws.id, input.id));
  if (getAffectedRows(updated) !== 1) return undefined;
  const [law] = await db.select().from(laws).where(eq(laws.id, input.id)).limit(1);
  return law;
}

export async function createChapter(input: { lawId: string; chapterNumber?: string; title?: string; sortOrder: number; userId: string }) {
  const db = getDatabase();
  if (input.chapterNumber) {
    const [existing] = await db.select({ id: chapters.id }).from(chapters).where(and(eq(chapters.lawId, input.lawId), eq(chapters.chapterNumber, input.chapterNumber))).limit(1);
    if (existing) throw new Error("A chapter with this number already exists in this Act.");
  }
  const chapterId = randomUUID();
  await db.insert(chapters).values({ id: chapterId, ...input, chapterNumber: input.chapterNumber || null, title: input.title || null, createdBy: input.userId, updatedBy: input.userId });
  const [chapter] = await db.select().from(chapters).where(eq(chapters.id, chapterId)).limit(1);
  if (!chapter) throw new Error("Chapter could not be created.");
  return chapter;
}

export async function updateChapter(input: { id: string; lawId: string; chapterNumber?: string; title?: string; sortOrder: number; userId: string }) {
  const db = getDatabase();
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from chapters where id = ${input.id} and law_id = ${input.lawId} for update`,
    );
    const [existingChapter] = await tx
      .select()
      .from(chapters)
      .where(and(eq(chapters.id, input.id), eq(chapters.lawId, input.lawId)))
      .limit(1);
    if (!existingChapter) throw new Error("Chapter was not found in this Act.");

    if (input.chapterNumber) {
      const [duplicate] = await tx
        .select({ id: chapters.id })
        .from(chapters)
        .where(
          and(
            eq(chapters.lawId, input.lawId),
            eq(chapters.chapterNumber, input.chapterNumber),
          ),
        )
        .limit(1);
      if (duplicate && duplicate.id !== input.id) {
        throw new Error("A chapter with this number already exists in this Act.");
      }
    }

    const now = new Date();
    const updated = await tx
      .update(chapters)
      .set({
        chapterNumber: input.chapterNumber || null,
        title: input.title || null,
        sortOrder: input.sortOrder,
        updatedBy: input.userId,
        updatedAt: now,
      })
      .where(and(eq(chapters.id, input.id), eq(chapters.lawId, input.lawId)));
    if (getAffectedRows(updated) !== 1) {
      throw new Error("Chapter could not be updated.");
    }

    await tx.insert(sectionReorderAuditEvents).values({
      id: randomUUID(),
      action: "CHAPTER_UPDATED",
      lawId: input.lawId,
      chapterId: existingChapter.id,
      sectionId: null,
      sectionNumber: null,
      oldSortOrder: null,
      newSortOrder: null,
      placement: null,
      targetSectionId: null,
      targetSectionNumber: null,
      changedByUserId: input.userId,
      changedAt: now,
      metadata: {
        old_chapter_number: existingChapter.chapterNumber,
        new_chapter_number: input.chapterNumber || null,
        old_title: existingChapter.title,
        new_title: input.title || null,
      },
    });

    const [chapter] = await tx
      .select()
      .from(chapters)
      .where(and(eq(chapters.id, input.id), eq(chapters.lawId, input.lawId)))
      .limit(1);
    return chapter;
  });
}

export async function createSection(input: { lawId: string; chapterId: string; sectionNumber: string; title: string; sortOrder: number; userId: string }) {
  const db = getDatabase();
  return db.transaction(async (tx) => {
    const [chapter] = await tx.select().from(chapters).where(and(eq(chapters.id, input.chapterId), eq(chapters.lawId, input.lawId))).limit(1);
    if (!chapter) throw new Error("Chapter does not belong to this Act.");
    const [existing] = await tx.select({ id: sections.id }).from(sections).where(and(eq(sections.lawId, input.lawId), eq(sections.sectionNumber, input.sectionNumber))).limit(1);
    if (existing) throw new Error("A section with this number already exists in this Act.");
    const sectionId = randomUUID();
    await tx.insert(sections).values({ id: sectionId, ...input, createdBy: input.userId, updatedBy: input.userId });
    await tx.insert(sectionRevisions).values({ id: randomUUID(), sectionId, revisionNumber: 1, status: "DRAFT", contentJson: emptyDocument, contentText: "", createdBy: input.userId, updatedBy: input.userId });
    const [section] = await tx.select().from(sections).where(eq(sections.id, sectionId)).limit(1);
    if (!section) throw new Error("Section could not be created.");
    return section;
  });
}

export async function updateSection(input: {
  id: string;
  lawId: string;
  sectionNumber: string;
  title: string;
  placement?: SectionPlacement;
  // This value is supplied only by a server-side authorization boundary.
  // It is the actor for both section metadata and reorder audit history.
  changedByUserId: string;
}) {
  const db = getDatabase();
  const placement = input.placement ?? { kind: "KEEP" as const };
  validateSectionPlacement(placement);

  return db.transaction(async (tx) => {
    // Read the source only long enough to identify its chapter. Reorders then
    // serialize on that chapter before locking any section rows, preventing
    // two editors moving different sections in one chapter from deadlocking.
    const [sourceSnapshot] = await tx
      .select()
      .from(sections)
      .where(and(eq(sections.id, input.id), eq(sections.lawId, input.lawId)))
      .limit(1);
    if (!sourceSnapshot) throw new Error("Section was not found in this Act.");

    if (placement.kind === "KEEP") {
      await tx.execute(
        sql`select id from sections where id = ${input.id} and law_id = ${input.lawId} for update`,
      );
    } else {
      await tx.execute(
        sql`select id from chapters where id = ${sourceSnapshot.chapterId} and law_id = ${input.lawId} for update`,
      );
      await tx.execute(
        sql`select id from sections where chapter_id = ${sourceSnapshot.chapterId} order by sort_order asc, created_at asc, id asc for update`,
      );
    }

    const [section] = await tx
      .select()
      .from(sections)
      .where(and(eq(sections.id, input.id), eq(sections.lawId, input.lawId)))
      .limit(1);
    if (!section) throw new Error("Section was not found in this Act.");
    if (
      placement.kind !== "KEEP" &&
      section.sectionNumber !== input.sectionNumber
    ) {
      throw new Error(
        "Save a statutory section-number change separately from repositioning.",
      );
    }

    const [existing] = await tx
      .select({ id: sections.id })
      .from(sections)
      .where(
        and(
          eq(sections.lawId, input.lawId),
          eq(sections.sectionNumber, input.sectionNumber),
        ),
      )
      .limit(1);
    if (existing && existing.id !== input.id) {
      throw new Error("A section with this number already exists in this Act.");
    }

    let reorderPlan: SectionRepositionPlan<
      typeof sections.$inferSelect
    > | null = null;
    let targetSection: typeof section | null = null;
    if (placement.kind !== "KEEP") {
      const chapterSections = await tx
        .select()
        .from(sections)
        .where(eq(sections.chapterId, section.chapterId))
        .orderBy(
          asc(sections.sortOrder),
          asc(sections.createdAt),
          asc(sections.id),
        );

      if (placement.kind === "BEFORE" || placement.kind === "AFTER") {
        const [target] = await tx
          .select()
          .from(sections)
          .where(eq(sections.id, placement.targetSectionId))
          .limit(1);
        if (!target) throw new Error("Target section was not found.");
        if (target.id === section.id) {
          throw new Error("A section cannot be positioned relative to itself.");
        }
        if (
          target.lawId !== input.lawId ||
          target.chapterId !== section.chapterId
        ) {
          throw new Error("Target section must belong to the same chapter.");
        }
        targetSection = target;
      }

      reorderPlan = planSectionReposition(
        chapterSections,
        section.id,
        placement,
      );
    }

    const now = new Date();
    const sourceUpdate = await tx
      .update(sections)
      .set({
        sectionNumber: input.sectionNumber,
        title: input.title,
        updatedBy: input.changedByUserId,
        updatedAt: now,
      })
      .where(eq(sections.id, input.id));
    if (getAffectedRows(sourceUpdate) !== 1) {
      throw new Error("Section could not be updated.");
    }

    if (reorderPlan?.didChange) {
      const sectionById = new Map(
        reorderPlan.orderedSections.map((chapterSection) => [
          chapterSection.id,
          chapterSection,
        ]),
      );
      for (const change of reorderPlan.changes) {
        if (change.oldSortOrder === change.newSortOrder) continue;
        const orderUpdate = await tx
          .update(sections)
          .set({
            sortOrder: change.newSortOrder,
            updatedBy: input.changedByUserId,
            updatedAt: now,
          })
          .where(
            and(
              eq(sections.id, change.id),
              eq(sections.chapterId, section.chapterId),
            ),
          );
        if (getAffectedRows(orderUpdate) !== 1) {
          throw new Error("Section order could not be updated.");
        }
      }

      await tx.insert(sectionReorderAuditEvents).values({
        id: randomUUID(),
        action: "SECTION_REORDERED",
        lawId: section.lawId,
        chapterId: section.chapterId,
        sectionId: section.id,
        sectionNumber: section.sectionNumber,
        oldSortOrder: reorderPlan.movedSection.oldSortOrder,
        newSortOrder: reorderPlan.movedSection.newSortOrder,
        placement: placement.kind,
        targetSectionId: targetSection?.id ?? null,
        targetSectionNumber: targetSection?.sectionNumber ?? null,
        changedByUserId: input.changedByUserId,
        changedAt: now,
        metadata: {
          moved_section: {
            id: section.id,
            old_sort_order: reorderPlan.movedSection.oldSortOrder,
            new_sort_order: reorderPlan.movedSection.newSortOrder,
            old_position: reorderPlan.movedSection.oldPosition,
            new_position: reorderPlan.movedSection.newPosition,
            old_previous_section_id: reorderPlan.oldPreviousSectionId,
            old_next_section_id: reorderPlan.oldNextSectionId,
            new_previous_section_id: reorderPlan.newPreviousSectionId,
            new_next_section_id: reorderPlan.newNextSectionId,
          },
          affected_sections: reorderPlan.affectedSections.map((change) => ({
            id: change.id,
            section_number: sectionById.get(change.id)?.sectionNumber ?? null,
            old_sort_order: change.oldSortOrder,
            new_sort_order: change.newSortOrder,
            old_position: change.oldPosition,
            new_position: change.newPosition,
          })),
        },
      });
    }

    const [updated] = await tx
      .select()
      .from(sections)
      .where(eq(sections.id, input.id))
      .limit(1);
    return updated;
  });
}

export async function bulkPublishDrafts(input: { lawId: string; sectionIds: string[]; userId: string }) {
  const selectedIds = [...new Set(input.sectionIds)];
  if (!selectedIds.length) return { published: 0, skipped: 0 };
  return getDatabase().transaction(async (tx) => {
    let published = 0;
    let skipped = 0;
    for (const sectionId of selectedIds) {
      await tx.execute(sql`select id from sections where id = ${sectionId} for update`);
      const [section] = await tx.select().from(sections).where(and(eq(sections.id, sectionId), eq(sections.lawId, input.lawId))).limit(1);
      if (!section) { skipped++; continue; }
      const [draft] = await tx.select().from(sectionRevisions).where(and(eq(sectionRevisions.sectionId, sectionId), eq(sectionRevisions.status, "DRAFT"))).orderBy(desc(sectionRevisions.revisionNumber)).limit(1);
      if (!draft) { skipped++; continue; }
      const validationError = publicationValidationError({ sectionId, revisionSectionId: draft.sectionId, status: draft.status, contentJson: draft.contentJson, contentText: draft.contentText });
      if (validationError) throw new Error(`Section ${section.sectionNumber}: ${validationError}`);
      const now = new Date();
      const revisionReason = resolveRevisionReason({ hasCurrentPublishedRevision: Boolean(section.currentPublishedRevisionId), requestedReason: section.currentPublishedRevisionId ? "LEGAL_CHANGE" : undefined, amendmentLinked: false });
      const result = await tx.update(sectionRevisions).set({ status: "PUBLISHED", publishedBy: input.userId, publishedAt: now, updatedBy: input.userId, updatedAt: now, revisionReason }).where(and(eq(sectionRevisions.id, draft.id), eq(sectionRevisions.status, "DRAFT")));
      if (getAffectedRows(result) !== 1) throw new Error(`Section ${section.sectionNumber}: draft is no longer available for publication.`);
      await tx.update(sections).set({ currentPublishedRevisionId: draft.id, updatedBy: input.userId, updatedAt: now }).where(eq(sections.id, sectionId));
      published++;
    }
    if (published) {
      await tx
        .update(laws)
        .set({ status: "PUBLISHED", updatedBy: input.userId, updatedAt: new Date() })
        .where(eq(laws.id, input.lawId));
    }
    return { published, skipped };
  });
}

export async function saveDraft(input: { lawId: string; sectionId: string; contentJson: unknown; userId: string; expectedUpdatedAt?: string }) {
  const db = getDatabase();
  const [section] = await db.select().from(sections).where(and(eq(sections.id, input.sectionId), eq(sections.lawId, input.lawId))).limit(1);
  if (!section) throw new Error("Section was not found in this Act.");
  const draft = await getDraft(section.id);
  if (!draft) throw new Error("No editable draft exists for this section.");
  if (input.expectedUpdatedAt && draft.updatedAt.toISOString() !== input.expectedUpdatedAt) throw new Error("This draft changed elsewhere. Reload before saving.");
  const savedResult = await db.update(sectionRevisions).set({ contentJson: input.contentJson, contentText: extractPlainText(input.contentJson), updatedBy: input.userId, updatedAt: new Date() }).where(and(eq(sectionRevisions.id, draft.id), eq(sectionRevisions.status, "DRAFT")));
  if (getAffectedRows(savedResult) !== 1) throw new Error("This draft is no longer available for editing.");
  const [saved] = await db.select().from(sectionRevisions).where(and(eq(sectionRevisions.id, draft.id), eq(sectionRevisions.status, "DRAFT"))).limit(1);
  return saved;
}

/**
 * Discards the current unpublished revision while preserving its section and
 * every published revision, including the section's published pointer.
 */
export async function deleteWorkingDraft(input: {
  lawId: string;
  sectionId: string;
}) {
  const db = getDatabase();

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`select id from sections where id = ${input.sectionId} and law_id = ${input.lawId} for update`,
    );
    const [section] = await tx
      .select({ id: sections.id })
      .from(sections)
      .where(and(eq(sections.id, input.sectionId), eq(sections.lawId, input.lawId)))
      .limit(1);
    if (!section) throw new Error("Section was not found in this Act.");

    const [draft] = await tx
      .select({ id: sectionRevisions.id })
      .from(sectionRevisions)
      .where(
        and(
          eq(sectionRevisions.sectionId, section.id),
          eq(sectionRevisions.status, "DRAFT"),
        ),
      )
      .orderBy(desc(sectionRevisions.revisionNumber))
      .limit(1);
    if (!draft) throw new Error("No editable draft exists for this section.");

    const deleted = await tx
      .delete(sectionRevisions)
      .where(
        and(
          eq(sectionRevisions.id, draft.id),
          eq(sectionRevisions.sectionId, section.id),
          eq(sectionRevisions.status, "DRAFT"),
        ),
      );
    if (getAffectedRows(deleted) !== 1) {
      throw new Error("This draft is no longer available for deletion.");
    }

    return draft.id;
  });
}

/**
 * Permanently removes only an isolated, unpublished draft section. This is
 * administrative cleanup; enacted or historically connected legal text must
 * remain available through the normal amendment and repeal workflows.
 */
export async function deleteDraftSection(input: {
  lawId: string;
  sectionId: string;
  userId: string;
}) {
  const db = getDatabase();

  try {
    return await db.transaction(async (tx) => {
      await tx.execute(
        sql`select id from sections where id = ${input.sectionId} and law_id = ${input.lawId} for update`,
      );
      const [section] = await tx
        .select()
        .from(sections)
        .where(and(eq(sections.id, input.sectionId), eq(sections.lawId, input.lawId)))
        .limit(1);
      if (!section) throw new LegalContentDeletionError("section-not-found");

      // Serialize against the existing chapter ordering workflow before
      // normalizing the surviving draft section positions.
      await tx.execute(
        sql`select id from chapters where id = ${section.chapterId} and law_id = ${input.lawId} for update`,
      );
      await tx.execute(
        sql`select id from sections where chapter_id = ${section.chapterId} order by sort_order asc, created_at asc, id asc for update`,
      );
      await tx.execute(
        sql`select id from section_revisions where section_id = ${section.id} for update`,
      );

      const revisionRows = await tx
        .select({ id: sectionRevisions.id, status: sectionRevisions.status })
        .from(sectionRevisions)
        .where(eq(sectionRevisions.sectionId, section.id));
      const revisionIds = revisionRows.map((revision) => revision.id);
      const [amendmentAction] = await tx
        .select({ id: amendmentActions.id })
        .from(amendmentActions)
        .where(
          or(
            eq(amendmentActions.sectionId, section.id),
            eq(amendmentActions.insertAfterSectionId, section.id),
            ...(revisionIds.length
              ? [inArray(amendmentActions.resultingRevisionId, revisionIds)]
              : []),
          ),
        )
        .limit(1);
      const [annotation] = await tx
        .select({ id: annotations.id })
        .from(annotations)
        .where(
          or(
            eq(annotations.sectionId, section.id),
            ...(revisionIds.length
              ? [inArray(annotations.sectionRevisionId, revisionIds)]
              : []),
          ),
        )
        .limit(1);
      const [bookmark] = await tx
        .select({ id: bookmarks.id })
        .from(bookmarks)
        .where(eq(bookmarks.sectionId, section.id))
        .limit(1);
      const [recentView] = await tx
        .select({ id: recentViews.id })
        .from(recentViews)
        .where(
          or(
            eq(recentViews.sectionId, section.id),
            ...(revisionIds.length
              ? [inArray(recentViews.sectionRevisionId, revisionIds)]
              : []),
          ),
        )
        .limit(1);
      const [editorNote] = await tx
        .select({ id: editorNotes.id })
        .from(editorNotes)
        .where(
          or(
            eq(editorNotes.sectionId, section.id),
            ...(revisionIds.length
              ? [inArray(editorNotes.sectionRevisionId, revisionIds)]
              : []),
          ),
        )
        .limit(1);
      const [relatedProvisionLink] = await tx
        .select({ id: sectionLinks.id })
        .from(sectionLinks)
        .where(
          or(
            eq(sectionLinks.sourceSectionId, section.id),
            eq(sectionLinks.targetSectionId, section.id),
          ),
        )
        .limit(1);

      const blockReason = getSectionDeletionBlockReason({
        sectionStatus: section.status,
        currentPublishedRevisionId: section.currentPublishedRevisionId,
        revisionStatuses: revisionRows.map((revision) => revision.status),
        hasAmendmentActions: Boolean(amendmentAction),
        hasAnnotations: Boolean(annotation),
        hasBookmarks: Boolean(bookmark),
        hasEditorNotes: Boolean(editorNote),
        hasRecentViews: Boolean(recentView),
        hasRelatedProvisionLinks: Boolean(relatedProvisionLink),
      });
      if (blockReason) throw new LegalContentDeletionError(blockReason);

      const chapterSections = await tx
        .select()
        .from(sections)
        .where(eq(sections.chapterId, section.chapterId))
        .orderBy(asc(sections.sortOrder), asc(sections.createdAt), asc(sections.id));
      const normalization = planSectionOrderNormalization(
        chapterSections.filter((candidate) => candidate.id !== section.id),
      );

      const removedRevisions = await tx
        .delete(sectionRevisions)
        .where(eq(sectionRevisions.sectionId, section.id));
      if (getAffectedRows(removedRevisions) !== 1) {
        throw new Error("Section draft revision could not be deleted.");
      }
      const removedSection = await tx
        .delete(sections)
        .where(and(eq(sections.id, section.id), eq(sections.lawId, input.lawId)));
      if (getAffectedRows(removedSection) !== 1) {
        throw new Error("Section could not be deleted.");
      }

      const now = new Date();
      for (const change of normalization.changes) {
        const updated = await tx
          .update(sections)
          .set({
            sortOrder: change.newSortOrder,
            updatedBy: input.userId,
            updatedAt: now,
          })
          .where(
            and(
              eq(sections.id, change.id),
              eq(sections.chapterId, section.chapterId),
            ),
          );
        if (getAffectedRows(updated) !== 1) {
          throw new Error("Section order could not be normalized.");
        }
      }

      await tx.insert(sectionReorderAuditEvents).values({
        id: randomUUID(),
        action: "SECTION_DELETED",
        lawId: section.lawId,
        chapterId: section.chapterId,
        sectionId: section.id,
        sectionNumber: section.sectionNumber,
        oldSortOrder: section.sortOrder,
        newSortOrder: null,
        placement: null,
        targetSectionId: null,
        targetSectionNumber: null,
        changedByUserId: input.userId,
        changedAt: now,
        metadata: {
          section_title: section.title,
          normalized_sections: normalization.changes.map((change) => ({
            id: change.id,
            old_sort_order: change.oldSortOrder,
            new_sort_order: change.newSortOrder,
          })),
        },
      });

      return section;
    });
  } catch (error) {
    if (error instanceof LegalContentDeletionError) throw error;
    if (isForeignKeyConstraintError(error)) {
      throw new LegalContentDeletionError("section-has-dependent-records");
    }
    throw error;
  }
}

export type SectionDeletionImpact = {
  amendmentActionCount: number;
  annotationCommentCount: number;
  annotationCount: number;
  bookmarkCount: number;
  draftRevisionCount: number;
  editorNoteCount: number;
  publishedRevisionCount: number;
  recentViewCount: number;
  relatedLinkCount: number;
};

/**
 * Returns only deletion impact counts. Private annotation or comment contents
 * are intentionally never selected or exposed to an administrator.
 */
export async function getSectionDeletionImpact(input: {
  lawId: string;
  sectionId: string;
}): Promise<SectionDeletionImpact | null> {
  const db = getDatabase();
  const [section] = await db
    .select({ id: sections.id })
    .from(sections)
    .where(and(eq(sections.id, input.sectionId), eq(sections.lawId, input.lawId)))
    .limit(1);
  if (!section) return null;

  const revisions = await db
    .select({ id: sectionRevisions.id, status: sectionRevisions.status })
    .from(sectionRevisions)
    .where(eq(sectionRevisions.sectionId, section.id));
  const revisionIds = revisions.map((revision) => revision.id);
  const annotationCondition = revisionIds.length
    ? or(
        eq(annotations.sectionId, section.id),
        inArray(annotations.sectionRevisionId, revisionIds),
      )
    : eq(annotations.sectionId, section.id);
  const recentViewCondition = revisionIds.length
    ? or(
        eq(recentViews.sectionId, section.id),
        inArray(recentViews.sectionRevisionId, revisionIds),
      )
    : eq(recentViews.sectionId, section.id);
  const editorNoteCondition = revisionIds.length
    ? or(
        eq(editorNotes.sectionId, section.id),
        inArray(editorNotes.sectionRevisionId, revisionIds),
      )
    : eq(editorNotes.sectionId, section.id);
  const amendmentActionCondition = revisionIds.length
    ? or(
        eq(amendmentActions.sectionId, section.id),
        eq(amendmentActions.insertAfterSectionId, section.id),
        inArray(amendmentActions.resultingRevisionId, revisionIds),
      )
    : or(
        eq(amendmentActions.sectionId, section.id),
        eq(amendmentActions.insertAfterSectionId, section.id),
      );

  const [annotationRows, bookmarkRows, recentViewRows, editorNoteRows, linkRows, amendmentActionRows] =
    await Promise.all([
      db.select({ id: annotations.id }).from(annotations).where(annotationCondition),
      db.select({ id: bookmarks.id }).from(bookmarks).where(eq(bookmarks.sectionId, section.id)),
      db.select({ id: recentViews.id }).from(recentViews).where(recentViewCondition),
      db.select({ id: editorNotes.id }).from(editorNotes).where(editorNoteCondition),
      db
        .select({ id: sectionLinks.id })
        .from(sectionLinks)
        .where(or(eq(sectionLinks.sourceSectionId, section.id), eq(sectionLinks.targetSectionId, section.id))),
      db.select({ id: amendmentActions.id }).from(amendmentActions).where(amendmentActionCondition),
    ]);
  const annotationIds = annotationRows.map((annotation) => annotation.id);
  const annotationCommentRows = annotationIds.length
    ? await db
        .select({ id: annotationComments.id })
        .from(annotationComments)
        .where(inArray(annotationComments.annotationId, annotationIds))
    : [];

  return {
    amendmentActionCount: amendmentActionRows.length,
    annotationCommentCount: annotationCommentRows.length,
    annotationCount: annotationRows.length,
    bookmarkCount: bookmarkRows.length,
    draftRevisionCount: revisions.filter((revision) => revision.status === "DRAFT").length,
    editorNoteCount: editorNoteRows.length,
    publishedRevisionCount: revisions.filter((revision) => revision.status === "PUBLISHED").length,
    recentViewCount: recentViewRows.length,
    relatedLinkCount: linkRows.length,
  };
}

/**
 * Permanently deletes a section only after server-side authorization has been
 * evaluated against its current revision history. Every dependent record is
 * removed in the same transaction and the immutable administrative audit row
 * contains counts only, never private user content.
 */
export async function permanentlyDeleteSection(input: {
  actor: PermanentSectionDeletionActor;
  deletionReason?: string;
  lawId: string;
  publishedDeletionConfirmation?: string;
  sectionId: string;
  userId: string;
}) {
  const db = getDatabase();

  try {
    return await db.transaction(async (tx) => {
      await tx.execute(
        sql`select id from sections where id = ${input.sectionId} and law_id = ${input.lawId} for update`,
      );
      const [section] = await tx
        .select()
        .from(sections)
        .where(and(eq(sections.id, input.sectionId), eq(sections.lawId, input.lawId)))
        .limit(1);
      if (!section) throw new LegalContentDeletionError("section-not-found");

      await tx.execute(
        sql`select id from chapters where id = ${section.chapterId} and law_id = ${input.lawId} for update`,
      );
      await tx.execute(
        sql`select id from sections where chapter_id = ${section.chapterId} order by sort_order asc, created_at asc, id asc for update`,
      );
      await tx.execute(
        sql`select id from section_revisions where section_id = ${section.id} for update`,
      );

      const revisionRows = await tx
        .select({ id: sectionRevisions.id, status: sectionRevisions.status })
        .from(sectionRevisions)
        .where(eq(sectionRevisions.sectionId, section.id));
      const revisionIds = revisionRows.map((revision) => revision.id);
      const hasPublishedHistory =
        Boolean(section.currentPublishedRevisionId) ||
        revisionRows.some((revision) => revision.status !== "DRAFT");
      const authorizationError = getPermanentSectionDeletionAuthorizationError({
        actor: input.actor,
        deletionReason: input.deletionReason,
        hasPublishedHistory,
        publishedDeletionConfirmation: input.publishedDeletionConfirmation,
      });
      if (authorizationError) throw new PermanentSectionDeletionError(authorizationError);

      const annotationCondition = revisionIds.length
        ? or(
            eq(annotations.sectionId, section.id),
            inArray(annotations.sectionRevisionId, revisionIds),
          )
        : eq(annotations.sectionId, section.id);
      const recentViewCondition = revisionIds.length
        ? or(
            eq(recentViews.sectionId, section.id),
            inArray(recentViews.sectionRevisionId, revisionIds),
          )
        : eq(recentViews.sectionId, section.id);
      const editorNoteCondition = revisionIds.length
        ? or(
            eq(editorNotes.sectionId, section.id),
            inArray(editorNotes.sectionRevisionId, revisionIds),
          )
        : eq(editorNotes.sectionId, section.id);
      const amendmentActionCondition = revisionIds.length
        ? or(
            eq(amendmentActions.sectionId, section.id),
            eq(amendmentActions.insertAfterSectionId, section.id),
            inArray(amendmentActions.resultingRevisionId, revisionIds),
          )
        : or(
            eq(amendmentActions.sectionId, section.id),
            eq(amendmentActions.insertAfterSectionId, section.id),
          );
      const [annotationRows, bookmarkRows, recentViewRows, editorNoteRows, linkRows, amendmentActionRows] =
        await Promise.all([
          tx.select({ id: annotations.id }).from(annotations).where(annotationCondition),
          tx.select({ id: bookmarks.id }).from(bookmarks).where(eq(bookmarks.sectionId, section.id)),
          tx.select({ id: recentViews.id }).from(recentViews).where(recentViewCondition),
          tx.select({ id: editorNotes.id }).from(editorNotes).where(editorNoteCondition),
          tx
            .select({ id: sectionLinks.id })
            .from(sectionLinks)
            .where(or(eq(sectionLinks.sourceSectionId, section.id), eq(sectionLinks.targetSectionId, section.id))),
          tx.select({ id: amendmentActions.id }).from(amendmentActions).where(amendmentActionCondition),
        ]);
      const annotationIds = annotationRows.map((annotation) => annotation.id);
      const annotationCommentRows = annotationIds.length
        ? await tx
            .select({ id: annotationComments.id })
            .from(annotationComments)
            .where(inArray(annotationComments.annotationId, annotationIds))
        : [];
      const impact: SectionDeletionImpact = {
        amendmentActionCount: amendmentActionRows.length,
        annotationCommentCount: annotationCommentRows.length,
        annotationCount: annotationRows.length,
        bookmarkCount: bookmarkRows.length,
        draftRevisionCount: revisionRows.filter((revision) => revision.status === "DRAFT").length,
        editorNoteCount: editorNoteRows.length,
        publishedRevisionCount: revisionRows.filter((revision) => revision.status === "PUBLISHED").length,
        recentViewCount: recentViewRows.length,
        relatedLinkCount: linkRows.length,
      };

      const chapterSections = await tx
        .select()
        .from(sections)
        .where(eq(sections.chapterId, section.chapterId))
        .orderBy(asc(sections.sortOrder), asc(sections.createdAt), asc(sections.id));
      const normalization = planSectionOrderNormalization(
        chapterSections.filter((candidate) => candidate.id !== section.id),
      );

      if (annotationIds.length) {
        await tx
          .delete(annotationComments)
          .where(inArray(annotationComments.annotationId, annotationIds));
      }
      await tx.delete(annotations).where(annotationCondition);
      await tx.delete(bookmarks).where(eq(bookmarks.sectionId, section.id));
      await tx.delete(recentViews).where(recentViewCondition);
      await tx.delete(editorNotes).where(editorNoteCondition);
      await tx
        .delete(sectionLinks)
        .where(or(eq(sectionLinks.sourceSectionId, section.id), eq(sectionLinks.targetSectionId, section.id)));
      await tx.delete(amendmentActions).where(amendmentActionCondition);
      await tx
        .update(sections)
        .set({ currentPublishedRevisionId: null, updatedBy: input.userId, updatedAt: new Date() })
        .where(eq(sections.id, section.id));
      if (revisionIds.length) {
        const removedRevisions = await tx
          .delete(sectionRevisions)
          .where(eq(sectionRevisions.sectionId, section.id));
        if (getAffectedRows(removedRevisions) !== revisionIds.length) {
          throw new Error("Section revision history could not be deleted.");
        }
      }
      const removedSection = await tx
        .delete(sections)
        .where(and(eq(sections.id, section.id), eq(sections.lawId, input.lawId)));
      if (getAffectedRows(removedSection) !== 1) {
        throw new Error("Section could not be deleted.");
      }

      const now = new Date();
      for (const change of normalization.changes) {
        const updated = await tx
          .update(sections)
          .set({
            sortOrder: change.newSortOrder,
            updatedBy: input.userId,
            updatedAt: now,
          })
          .where(
            and(
              eq(sections.id, change.id),
              eq(sections.chapterId, section.chapterId),
            ),
          );
        if (getAffectedRows(updated) !== 1) {
          throw new Error("Section order could not be normalized.");
        }
      }

      await tx.insert(sectionReorderAuditEvents).values({
        id: randomUUID(),
        action: "SECTION_DELETED",
        lawId: section.lawId,
        chapterId: section.chapterId,
        sectionId: section.id,
        sectionNumber: section.sectionNumber,
        oldSortOrder: section.sortOrder,
        newSortOrder: null,
        placement: null,
        targetSectionId: null,
        targetSectionNumber: null,
        changedByUserId: input.userId,
        changedAt: now,
        metadata: {
          deletion_reason: input.deletionReason?.trim() || null,
          had_published_history: hasPublishedHistory,
          section_title: section.title,
          affected_dependencies: {
            amendment_actions: impact.amendmentActionCount,
            annotation_comments: impact.annotationCommentCount,
            annotations: impact.annotationCount,
            bookmarks: impact.bookmarkCount,
            drafts: impact.draftRevisionCount,
            editor_notes: impact.editorNoteCount,
            published_revisions: impact.publishedRevisionCount,
            recent_views: impact.recentViewCount,
            related_links: impact.relatedLinkCount,
          },
          normalized_sections: normalization.changes.map((change) => ({
            id: change.id,
            old_sort_order: change.oldSortOrder,
            new_sort_order: change.newSortOrder,
          })),
        },
      });

      return { impact, section };
    });
  } catch (error) {
    if (
      error instanceof LegalContentDeletionError ||
      error instanceof PermanentSectionDeletionError
    ) {
      throw error;
    }
    if (isForeignKeyConstraintError(error)) {
      throw new LegalContentDeletionError("section-has-dependent-records");
    }
    throw error;
  }
}

/** Removes an empty chapter without ever cascading to its sections. */
export async function deleteEmptyChapter(input: {
  lawId: string;
  chapterId: string;
  userId: string;
}) {
  const db = getDatabase();

  try {
    return await db.transaction(async (tx) => {
      await tx.execute(
        sql`select id from chapters where id = ${input.chapterId} and law_id = ${input.lawId} for update`,
      );
      await tx.execute(
        sql`select id from sections where chapter_id = ${input.chapterId} for update`,
      );
      const [chapter] = await tx
        .select()
        .from(chapters)
        .where(and(eq(chapters.id, input.chapterId), eq(chapters.lawId, input.lawId)))
        .limit(1);
      if (!chapter) throw new LegalContentDeletionError("chapter-not-found");

      const chapterSections = await tx
        .select({ id: sections.id })
        .from(sections)
        .where(eq(sections.chapterId, chapter.id));
      const [amendmentAction] = await tx
        .select({ id: amendmentActions.id })
        .from(amendmentActions)
        .where(eq(amendmentActions.chapterId, chapter.id))
        .limit(1);
      const blockReason = getChapterDeletionBlockReason({
        sectionCount: chapterSections.length,
        hasAmendmentActions: Boolean(amendmentAction),
      });
      if (blockReason) throw new LegalContentDeletionError(blockReason);

      const removed = await tx
        .delete(chapters)
        .where(and(eq(chapters.id, chapter.id), eq(chapters.lawId, input.lawId)));
      if (getAffectedRows(removed) !== 1) {
        throw new Error("Chapter could not be deleted.");
      }

      const now = new Date();
      await tx.insert(sectionReorderAuditEvents).values({
        id: randomUUID(),
        action: "CHAPTER_DELETED",
        lawId: chapter.lawId,
        chapterId: chapter.id,
        sectionId: null,
        sectionNumber: null,
        oldSortOrder: null,
        newSortOrder: null,
        placement: null,
        targetSectionId: null,
        targetSectionNumber: null,
        changedByUserId: input.userId,
        changedAt: now,
        metadata: {
          chapter_number: chapter.chapterNumber,
          chapter_title: chapter.title,
          chapter_sort_order: chapter.sortOrder,
        },
      });

      return chapter;
    });
  } catch (error) {
    if (error instanceof LegalContentDeletionError) throw error;
    if (isForeignKeyConstraintError(error)) {
      throw new LegalContentDeletionError("chapter-has-dependent-records");
    }
    throw error;
  }
}

function isForeignKeyConstraintError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const databaseError = error as { code?: unknown; errno?: unknown };
  return databaseError.code === "ER_ROW_IS_REFERENCED" ||
    databaseError.code === "ER_ROW_IS_REFERENCED_2" ||
    databaseError.errno === 1451;
}

/**
 * Deletes a legal instrument in one transaction. Draft-only editors may only
 * remove unhistorical drafts; a Super Admin may remove published legal
 * content after explicit confirmation, provided no private or cross-instrument
 * record would be touched.
 */
export async function deleteLawInstrument(input: {
  lawId: string;
  actor: InstrumentDeletionActor;
  publishedDeletionConfirmation?: string | null;
}) {
  const db = getDatabase();

  try {
    return await db.transaction(async (tx) => {
      const lawId = input.lawId;
    // These locks serialize this operation with the existing publish flows and
    // prevent child records from being created under the instrument mid-delete.
    await tx.execute(sql`select id from laws where id = ${lawId} for update`);
    await tx.execute(sql`select id from chapters where law_id = ${lawId} for update`);
    await tx.execute(sql`select id from sections where law_id = ${lawId} for update`);
    await tx.execute(sql`select id from amendments where law_id = ${lawId} for update`);
    await tx.execute(sql`select id from editor_notes where law_id = ${lawId} for update`);

    const [law] = await tx.select().from(laws).where(eq(laws.id, lawId)).limit(1);
    if (!law) {
      throw new InstrumentDeletionError("instrument-not-found");
    }
    const chapterRows = await tx
      .select({ id: chapters.id })
      .from(chapters)
      .where(eq(chapters.lawId, lawId));
    const sectionRows = await tx
      .select({
        id: sections.id,
        status: sections.status,
        currentPublishedRevisionId: sections.currentPublishedRevisionId,
      })
      .from(sections)
      .where(eq(sections.lawId, lawId));
    const amendmentRows = await tx
      .select({ id: amendments.id, status: amendments.status })
      .from(amendments)
      .where(eq(amendments.lawId, lawId));
    const noteRows = await tx
      .select({
        id: editorNotes.id,
        status: editorNotes.status,
        sectionId: editorNotes.sectionId,
        sectionRevisionId: editorNotes.sectionRevisionId,
      })
      .from(editorNotes)
      .where(eq(editorNotes.lawId, lawId));

    const sectionIds = sectionRows.map((section) => section.id);
    const chapterIds = chapterRows.map((chapter) => chapter.id);
    const amendmentIds = amendmentRows.map((amendment) => amendment.id);
    const revisionRows = sectionIds.length
      ? await tx
          .select({
            id: sectionRevisions.id,
            status: sectionRevisions.status,
            amendmentId: sectionRevisions.amendmentId,
          })
          .from(sectionRevisions)
          .where(inArray(sectionRevisions.sectionId, sectionIds))
      : [];
    const authorizationError = getInstrumentDeletionAuthorizationError({
      actor: input.actor,
      publishedDeletionConfirmation: input.publishedDeletionConfirmation,
      instrumentStatus: law.status,
      sections: sectionRows,
      revisionStatuses: revisionRows.map((revision) => revision.status),
      amendmentStatuses: amendmentRows.map((amendment) => amendment.status),
      editorNoteStatuses: noteRows.map((note) => note.status),
    });
    if (authorizationError) {
      throw new InstrumentDeletionError(authorizationError);
    }
    const revisionIds = revisionRows.map((revision) => revision.id);
    const ownedSectionIds = new Set(sectionIds);
    const ownedChapterIds = new Set(chapterIds);
    const ownedAmendmentIds = new Set(amendmentIds);
    const ownedRevisionIds = new Set(revisionIds);

    // A corrupt cross-instrument pointer must never cause this deletion to
    // remove or alter another instrument's legal history.
    if (
      sectionRows.some(
        (section) =>
          section.currentPublishedRevisionId &&
          !ownedRevisionIds.has(section.currentPublishedRevisionId),
      ) ||
      revisionRows.some(
        (revision) =>
          revision.amendmentId && !ownedAmendmentIds.has(revision.amendmentId),
      ) ||
      noteRows.some(
        (note) =>
          (note.sectionId && !ownedSectionIds.has(note.sectionId)) ||
          (note.sectionRevisionId &&
            !ownedRevisionIds.has(note.sectionRevisionId)),
      )
    ) {
      throw new InstrumentDeletionError("has-unsafe-dependencies");
    }

    if (amendmentIds.length) {
      const ownedActionRows = await tx
        .select({
          sectionId: amendmentActions.sectionId,
          chapterId: amendmentActions.chapterId,
          insertAfterSectionId: amendmentActions.insertAfterSectionId,
          resultingRevisionId: amendmentActions.resultingRevisionId,
        })
        .from(amendmentActions)
        .where(inArray(amendmentActions.amendmentId, amendmentIds));
      if (
        ownedActionRows.some(
          (action) =>
            (action.sectionId && !ownedSectionIds.has(action.sectionId)) ||
            (action.chapterId && !ownedChapterIds.has(action.chapterId)) ||
            (action.insertAfterSectionId &&
              !ownedSectionIds.has(action.insertAfterSectionId)) ||
            (action.resultingRevisionId &&
              !ownedRevisionIds.has(action.resultingRevisionId)),
        )
      ) {
        throw new InstrumentDeletionError("has-unsafe-dependencies");
      }
    }

    // Other instruments may retain amendment actions that reference this
    // instrument. Those references are never deleted as a side effect.
    if (sectionIds.length || chapterIds.length || revisionIds.length) {
      const actionReferenceConditions = [];
      if (sectionIds.length) {
        actionReferenceConditions.push(
          inArray(amendmentActions.sectionId, sectionIds),
          inArray(amendmentActions.insertAfterSectionId, sectionIds),
        );
      }
      if (chapterIds.length) {
        actionReferenceConditions.push(
          inArray(amendmentActions.chapterId, chapterIds),
        );
      }
      if (revisionIds.length) {
        actionReferenceConditions.push(
          inArray(amendmentActions.resultingRevisionId, revisionIds),
        );
      }
      const referencedActions = await tx
        .select({ id: amendmentActions.id, amendmentId: amendmentActions.amendmentId })
        .from(amendmentActions)
        .where(or(...actionReferenceConditions));
      if (
        referencedActions.some(
          (action) => !ownedAmendmentIds.has(action.amendmentId),
        )
      ) {
        throw new InstrumentDeletionError("has-unsafe-dependencies");
      }
    }

    if (sectionIds.length || revisionIds.length) {
      const privateResearchConditions = [];
      if (sectionIds.length) {
        privateResearchConditions.push(inArray(annotations.sectionId, sectionIds));
      }
      if (revisionIds.length) {
        privateResearchConditions.push(
          inArray(annotations.sectionRevisionId, revisionIds),
        );
      }
      const [annotation] = await tx
        .select({ id: annotations.id })
        .from(annotations)
        .where(or(...privateResearchConditions))
        .limit(1);
      const [bookmark] = sectionIds.length
        ? await tx
            .select({ id: bookmarks.id })
            .from(bookmarks)
            .where(inArray(bookmarks.sectionId, sectionIds))
            .limit(1)
        : [];
      const recentViewConditions = [];
      if (sectionIds.length) {
        recentViewConditions.push(inArray(recentViews.sectionId, sectionIds));
      }
      if (revisionIds.length) {
        recentViewConditions.push(
          inArray(recentViews.sectionRevisionId, revisionIds),
        );
      }
      const [recentView] = await tx
        .select({ id: recentViews.id })
        .from(recentViews)
        .where(or(...recentViewConditions))
        .limit(1);
      if (annotation || bookmark || recentView) {
        throw new InstrumentDeletionError("has-private-research-records");
      }
    }

    // Remove only links wholly owned by this instrument. A link owned by
    // another instrument is a dependency, not content to delete.
    if (sectionIds.length) {
      const linkedRows = await tx
        .select({
          id: sectionLinks.id,
          sourceSectionId: sectionLinks.sourceSectionId,
          targetSectionId: sectionLinks.targetSectionId,
        })
        .from(sectionLinks)
        .where(
          or(
            inArray(sectionLinks.sourceSectionId, sectionIds),
            inArray(sectionLinks.targetSectionId, sectionIds),
          ),
        );
      if (
        linkedRows.some(
          (link) =>
            !ownedSectionIds.has(link.sourceSectionId) ||
            !ownedSectionIds.has(link.targetSectionId),
        )
      ) {
        throw new InstrumentDeletionError("has-unsafe-dependencies");
      }

      const noteReferenceConditions = [
        inArray(editorNotes.sectionId, sectionIds),
      ];
      if (revisionIds.length) {
        noteReferenceConditions.push(
          inArray(editorNotes.sectionRevisionId, revisionIds),
        );
      }
      const referencedNotes = await tx
        .select({ id: editorNotes.id, lawId: editorNotes.lawId })
        .from(editorNotes)
        .where(or(...noteReferenceConditions));
      if (referencedNotes.some((note) => note.lawId !== lawId)) {
        throw new InstrumentDeletionError("has-unsafe-dependencies");
      }

      await tx
        .delete(sectionLinks)
        .where(
          or(
            inArray(sectionLinks.sourceSectionId, sectionIds),
            inArray(sectionLinks.targetSectionId, sectionIds),
          ),
        );
    }

    // Every remaining record is owned by this instrument. For a published
    // instrument this is the deliberate, Super Admin-confirmed removal of its
    // legal history; private and cross-instrument records were blocked above.
    // The order follows the RESTRICT foreign keys rather than adding cascades.
    await tx.delete(editorNotes).where(eq(editorNotes.lawId, lawId));
    if (amendmentIds.length) {
      await tx
        .delete(amendmentActions)
        .where(inArray(amendmentActions.amendmentId, amendmentIds));
    }
    if (sectionIds.length) {
      // Published sections point at a revision through a restrictive foreign
      // key. Clear only pointers owned by this transaction before deleting the
      // now-confirmed revision set.
      await tx
        .update(sections)
        .set({ currentPublishedRevisionId: null })
        .where(inArray(sections.id, sectionIds));
      await tx
        .delete(sectionRevisions)
        .where(inArray(sectionRevisions.sectionId, sectionIds));
      await tx.delete(sections).where(inArray(sections.id, sectionIds));
    }
    if (amendmentIds.length) {
      await tx.delete(amendments).where(inArray(amendments.id, amendmentIds));
    }
    await tx.delete(chapters).where(eq(chapters.lawId, lawId));
    await tx.delete(laws).where(eq(laws.id, lawId));

    return law;
    });
  } catch (error) {
    if (error instanceof InstrumentDeletionError) throw error;
    // A new dependent record may be committed immediately before the
    // transaction obtains its final delete lock. The transaction rolls back,
    // and this maps the database's final guard to a safe domain error.
    if (isForeignKeyConstraintError(error)) {
      throw new InstrumentDeletionError("has-unsafe-dependencies");
    }
    throw error;
  }
}
