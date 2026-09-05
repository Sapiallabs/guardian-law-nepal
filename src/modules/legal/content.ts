import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { getAffectedRows } from "@/db/write-result";
import { amendmentActions, chapters, laws, sectionRevisions, sections } from "@/db/schema";
import { emptyDocument, extractPlainText } from "./rich-text";
import { publicationValidationError } from "./publication";
import { resolveRevisionReason, type RevisionReason } from "./revision-classification";
export { emptyDocument, extractPlainText } from "./rich-text";

export async function listLaws() {
  return getDatabase().select().from(laws).orderBy(desc(laws.updatedAt));
}

export async function getLawWorkspace(lawId: string) {
  const db = getDatabase();
  const [law] = await db.select().from(laws).where(eq(laws.id, lawId)).limit(1);
  if (!law) return null;
  const chapterRows = await db.select().from(chapters).where(eq(chapters.lawId, lawId)).orderBy(asc(chapters.sortOrder), asc(chapters.createdAt));
  const sectionRows = await db.select().from(sections).where(eq(sections.lawId, lawId)).orderBy(asc(sections.sortOrder), asc(sections.createdAt));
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
    if (!section?.currentPublishedRevisionId) throw new Error("Section has no editable or published revision.");
    const [published] = await tx.select().from(sectionRevisions).where(and(eq(sectionRevisions.id, section.currentPublishedRevisionId), eq(sectionRevisions.sectionId, sectionId), eq(sectionRevisions.status, "PUBLISHED"))).limit(1);
    if (!published) throw new Error("Current published revision is invalid.");
    const [next] = await tx.select({ number: sql<number>`coalesce(max(${sectionRevisions.revisionNumber}), 0)` }).from(sectionRevisions).where(eq(sectionRevisions.sectionId, sectionId));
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
    return revision.id;
  });
}

export async function createLaw(input: { title: string; shortTitle?: string; slug: string; legalFamilyId?: string; instrumentType?: string; instrumentYear?: string; provisionLabel?: string; userId: string }) {
  const db = getDatabase();
  const lawId = randomUUID();
  await db.insert(laws).values({ id: lawId, title: input.title, shortTitle: input.shortTitle || null, slug: input.slug, legalFamilyId: input.legalFamilyId || null, instrumentType: input.instrumentType || "ACT", instrumentYear: input.instrumentYear || null, provisionLabel: input.provisionLabel || "Section", createdBy: input.userId, updatedBy: input.userId });
  const [law] = await db.select().from(laws).where(eq(laws.id, lawId)).limit(1);
  if (!law) throw new Error("Law could not be created.");
  return law;
}

export async function updateLaw(input: { id: string; title: string; shortTitle?: string; slug: string; legalFamilyId?: string; instrumentType: string; instrumentYear?: string; provisionLabel: string; userId: string }) {
  const db = getDatabase();
  const updated = await db.update(laws).set({ title: input.title, shortTitle: input.shortTitle || null, slug: input.slug, legalFamilyId: input.legalFamilyId || null, instrumentType: input.instrumentType, instrumentYear: input.instrumentYear || null, provisionLabel: input.provisionLabel, updatedBy: input.userId, updatedAt: new Date() }).where(eq(laws.id, input.id));
  if (getAffectedRows(updated) !== 1) return undefined;
  const [law] = await db.select().from(laws).where(eq(laws.id, input.id)).limit(1);
  return law;
}

export async function createChapter(input: { lawId: string; chapterNumber?: string; title?: string; sortOrder: number; userId: string }) {
  const db = getDatabase();
  const chapterId = randomUUID();
  await db.insert(chapters).values({ id: chapterId, ...input, chapterNumber: input.chapterNumber || null, title: input.title || null, createdBy: input.userId, updatedBy: input.userId });
  const [chapter] = await db.select().from(chapters).where(eq(chapters.id, chapterId)).limit(1);
  if (!chapter) throw new Error("Chapter could not be created.");
  return chapter;
}

export async function updateChapter(input: { id: string; lawId: string; chapterNumber?: string; title?: string; sortOrder: number; userId: string }) {
  const db = getDatabase();
  const updated = await db.update(chapters).set({ chapterNumber: input.chapterNumber || null, title: input.title || null, sortOrder: input.sortOrder, updatedBy: input.userId, updatedAt: new Date() }).where(and(eq(chapters.id, input.id), eq(chapters.lawId, input.lawId)));
  if (getAffectedRows(updated) !== 1) return undefined;
  const [chapter] = await db.select().from(chapters).where(and(eq(chapters.id, input.id), eq(chapters.lawId, input.lawId))).limit(1);
  return chapter;
}

export async function createSection(input: { lawId: string; chapterId: string; sectionNumber: string; title: string; sortOrder: number; userId: string }) {
  const db = getDatabase();
  return db.transaction(async (tx) => {
    const [chapter] = await tx.select().from(chapters).where(and(eq(chapters.id, input.chapterId), eq(chapters.lawId, input.lawId))).limit(1);
    if (!chapter) throw new Error("Chapter does not belong to this Act.");
    const sectionId = randomUUID();
    await tx.insert(sections).values({ id: sectionId, ...input, createdBy: input.userId, updatedBy: input.userId });
    await tx.insert(sectionRevisions).values({ id: randomUUID(), sectionId, revisionNumber: 1, status: "DRAFT", contentJson: emptyDocument, contentText: "", createdBy: input.userId, updatedBy: input.userId });
    const [section] = await tx.select().from(sections).where(eq(sections.id, sectionId)).limit(1);
    if (!section) throw new Error("Section could not be created.");
    return section;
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
