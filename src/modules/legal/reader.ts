import "server-only";
import { and, asc, desc, eq, inArray, ne } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { amendmentActions, amendments, chapters, laws, sectionRevisions, sections } from "@/db/schema";
import { listPublishedAmendments } from "./amendments";

const published = eq(sectionRevisions.status, "PUBLISHED");

export async function getPublishedLaws() {
  const rows = await getDatabase().selectDistinct({ id: laws.id, title: laws.title, shortTitle: laws.shortTitle, slug: laws.slug, description: laws.description, legalFamilyId: laws.legalFamilyId, instrumentType: laws.instrumentType }).from(laws).innerJoin(sections, eq(sections.lawId, laws.id)).innerJoin(sectionRevisions, and(eq(sectionRevisions.id, sections.currentPublishedRevisionId), published)).orderBy(asc(laws.title), asc(laws.id));
  return rows;
}

export async function listPublishedFamilyInstruments(familyId: string) {
  return getDatabase()
    .selectDistinct({ id: laws.id, title: laws.title, slug: laws.slug })
    .from(laws)
    .innerJoin(sections, eq(sections.lawId, laws.id))
    .innerJoin(
      sectionRevisions,
      and(eq(sectionRevisions.id, sections.currentPublishedRevisionId), published),
    )
    .where(eq(laws.legalFamilyId, familyId))
    .orderBy(asc(laws.title), asc(laws.id));
}

export async function getPublishedLawBySlug(slug: string) {
  const db = getDatabase();
  const [law] = await db.select().from(laws).where(eq(laws.slug, slug)).limit(1);
  if (!law) return null;
  const chapterRows = await db.select().from(chapters).where(eq(chapters.lawId, law.id)).orderBy(asc(chapters.sortOrder), asc(chapters.createdAt), asc(chapters.id));
  const rows = await db.select({ section: sections }).from(sections).innerJoin(sectionRevisions, and(eq(sectionRevisions.id, sections.currentPublishedRevisionId), published)).where(eq(sections.lawId, law.id)).orderBy(asc(sections.sortOrder), asc(sections.createdAt), asc(sections.id));
  if (!rows.length) return null;
  return { law, chapters: chapterRows.map((chapter) => ({ ...chapter, sections: rows.map((row) => row.section).filter((section) => section.chapterId === chapter.id) })) };
}

export async function getPublishedSection(lawSlug: string, sectionId: string, revisionId?: string) {
  const db = getDatabase();
  const [row] = await db.select({ law: laws, chapter: chapters, section: sections, revision: sectionRevisions }).from(sections).innerJoin(laws, eq(sections.lawId, laws.id)).innerJoin(chapters, eq(sections.chapterId, chapters.id)).innerJoin(sectionRevisions, revisionId ? and(eq(sectionRevisions.id, revisionId), eq(sectionRevisions.sectionId, sections.id), published) : and(eq(sectionRevisions.id, sections.currentPublishedRevisionId), published)).where(and(eq(laws.slug, lawSlug), eq(sections.id, sectionId))).limit(1);
  if (!row) return null;
  return { ...row, isCurrent: row.section.currentPublishedRevisionId === row.revision.id };
}

export async function getPreviousPublishedRevision(sectionId: string, currentRevisionId: string) {
  const [revision] = await getDatabase().select().from(sectionRevisions).where(and(eq(sectionRevisions.sectionId, sectionId), eq(sectionRevisions.status, "PUBLISHED"), ne(sectionRevisions.id, currentRevisionId))).orderBy(desc(sectionRevisions.revisionNumber)).limit(1);
  return revision || null;
}

export async function getPublishedHistory(lawSlug: string, sectionId: string) {
  const current = await getPublishedSection(lawSlug, sectionId);
  if (!current) return null;
  const revisions = await getDatabase().select().from(sectionRevisions).where(and(eq(sectionRevisions.sectionId, sectionId), published, eq(sectionRevisions.revisionReason, "LEGAL_CHANGE"))).orderBy(desc(sectionRevisions.revisionNumber));
  const revisionIds = revisions.map((revision) => revision.id);
  const actions = revisionIds.length ? await getDatabase().select({ action: amendmentActions, amendment: amendments }).from(amendmentActions).innerJoin(amendments, eq(amendmentActions.amendmentId, amendments.id)).where(and(inArray(amendmentActions.resultingRevisionId, revisionIds), eq(amendments.status, "PUBLISHED"))) : [];
  const register = await listPublishedAmendments(current.law.id);
  const serials = new Map(register.map((amendment) => [amendment.id, amendment.serial]));
  return { current, revisions: revisions.map((revision) => { const amendmentAction = actions.find((item) => item.action.resultingRevisionId === revision.id) || null; return { ...revision, amendmentAction, amendmentSerial: amendmentAction ? serials.get(amendmentAction.amendment.id) || null : null }; }) };
}
