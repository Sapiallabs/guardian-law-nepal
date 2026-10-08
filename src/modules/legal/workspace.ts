import "server-only";
import { randomUUID } from "node:crypto";

import { and, desc, eq, inArray, ne } from "drizzle-orm";

import { getDatabase } from "@/db/client";
import { getAffectedRows } from "@/db/write-result";
import {
  annotationComments,
  annotations,
  bookmarks,
  laws,
  recentViews,
  sectionRevisions,
  sections,
} from "@/db/schema";

export type Anchor = { start: number; end: number };

export async function getUserAnnotationsForRevision(userId: string, revisionId: string) {
  const db = getDatabase();
  const highlights = await db.select().from(annotations).where(and(eq(annotations.userId, userId), eq(annotations.sectionRevisionId, revisionId))).orderBy(annotations.createdAt);
  const ids = highlights.map((highlight) => highlight.id);
  const comments = ids.length ? await db.select().from(annotationComments).where(and(eq(annotationComments.userId, userId), inArray(annotationComments.annotationId, ids))).orderBy(annotationComments.createdAt) : [];
  return highlights.map((highlight) => ({ ...highlight, comments: comments.filter((comment) => comment.annotationId === highlight.id) }));
}

/**
 * Earlier annotations intentionally remain on their immutable revision. This
 * lookup is only for the current-reader notice; it never migrates an anchor.
 */
export async function getUserPreviousAnnotationsForSection(
  userId: string,
  sectionId: string,
  currentRevisionId: string,
) {
  return getDatabase()
    .select({
      annotationId: annotations.id,
      revisionId: sectionRevisions.id,
      revisionNumber: sectionRevisions.revisionNumber,
    })
    .from(annotations)
    .innerJoin(
      sectionRevisions,
      eq(annotations.sectionRevisionId, sectionRevisions.id),
    )
    .where(
      and(
        eq(annotations.userId, userId),
        eq(annotations.sectionId, sectionId),
        ne(annotations.sectionRevisionId, currentRevisionId),
      ),
    )
    .orderBy(desc(sectionRevisions.revisionNumber), desc(annotations.createdAt));
}

export async function createAnnotation(input: { userId: string; sectionId: string; revisionId: string; selectedText: string; anchor: Anchor; noteContent?: string }) {
  const db = getDatabase();
  const [revision] = await db.select({ id: sectionRevisions.id }).from(sectionRevisions).where(and(eq(sectionRevisions.id, input.revisionId), eq(sectionRevisions.sectionId, input.sectionId), eq(sectionRevisions.status, "PUBLISHED"))).limit(1);
  if (!revision) throw new Error("Published revision was not found.");
  return db.transaction(async (tx) => {
    const annotationId = randomUUID();
    await tx.insert(annotations).values({ id: annotationId, userId: input.userId, sectionId: input.sectionId, sectionRevisionId: input.revisionId, selectedText: input.selectedText, anchor: input.anchor, noteContent: null });
    if (input.noteContent?.trim()) await tx.insert(annotationComments).values({ id: randomUUID(), annotationId, userId: input.userId, commentContent: input.noteContent.trim() });
    const [annotation] = await tx.select().from(annotations).where(eq(annotations.id, annotationId)).limit(1);
    if (!annotation) throw new Error("Highlight could not be created.");
    return annotation;
  });
}

export async function addAnnotationComment(userId: string, annotationId: string, commentContent: string) {
  const db = getDatabase();
  const [annotation] = await db.select({ id: annotations.id }).from(annotations).where(and(eq(annotations.id, annotationId), eq(annotations.userId, userId))).limit(1);
  if (!annotation) throw new Error("Highlight was not found.");
  const commentId = randomUUID();
  await db.insert(annotationComments).values({ id: commentId, annotationId, userId, commentContent });
  const [comment] = await db.select().from(annotationComments).where(eq(annotationComments.id, commentId)).limit(1);
  if (!comment) throw new Error("Comment could not be created.");
  return comment;
}

export async function updateUserAnnotationComment(userId: string, commentId: string, commentContent: string) {
  const db = getDatabase();
  const [existing] = await db.select({ id: annotationComments.id }).from(annotationComments).where(and(eq(annotationComments.id, commentId), eq(annotationComments.userId, userId))).limit(1);
  if (!existing) throw new Error("Comment was not found.");
  const updated = await db.update(annotationComments).set({ commentContent, updatedAt: new Date() }).where(and(eq(annotationComments.id, commentId), eq(annotationComments.userId, userId)));
  if (getAffectedRows(updated) !== 1) throw new Error("Comment was not found.");
  const [row] = await db.select().from(annotationComments).where(and(eq(annotationComments.id, commentId), eq(annotationComments.userId, userId))).limit(1);
  if (!row) throw new Error("Comment was not found.");
  return row;
}

export async function deleteUserAnnotationComment(userId: string, commentId: string) {
  const db = getDatabase();
  const [existing] = await db.select({ id: annotationComments.id }).from(annotationComments).where(and(eq(annotationComments.id, commentId), eq(annotationComments.userId, userId))).limit(1);
  if (!existing) throw new Error("Comment was not found.");
  const deleted = await db.delete(annotationComments).where(and(eq(annotationComments.id, commentId), eq(annotationComments.userId, userId)));
  if (getAffectedRows(deleted) !== 1) throw new Error("Comment was not found.");
}

export async function deleteUserAnnotation(userId: string, annotationId: string) {
  const db = getDatabase();
  const [existing] = await db.select({ id: annotations.id }).from(annotations).where(and(eq(annotations.id, annotationId), eq(annotations.userId, userId))).limit(1);
  if (!existing) throw new Error("Annotation was not found.");
  const deleted = await db.delete(annotations).where(and(eq(annotations.id, annotationId), eq(annotations.userId, userId)));
  if (getAffectedRows(deleted) !== 1) throw new Error("Annotation was not found.");
}

export async function deleteUserPreviousAnnotationsForSection(
  userId: string,
  sectionId: string,
  currentRevisionId: string,
) {
  const db = getDatabase();
  const [section] = await db
    .select({ currentPublishedRevisionId: sections.currentPublishedRevisionId })
    .from(sections)
    .where(eq(sections.id, sectionId))
    .limit(1);
  if (section?.currentPublishedRevisionId !== currentRevisionId) {
    throw new Error("The current section revision has changed. Reload before deleting annotations.");
  }

  await db
    .delete(annotations)
    .where(
      and(
        eq(annotations.userId, userId),
        eq(annotations.sectionId, sectionId),
        ne(annotations.sectionRevisionId, currentRevisionId),
      ),
    );
}
export async function toggleBookmark(userId: string, sectionId: string) { const db = getDatabase(); const [existing] = await db.select().from(bookmarks).where(and(eq(bookmarks.userId, userId), eq(bookmarks.sectionId, sectionId))).limit(1); if (existing) { await db.delete(bookmarks).where(eq(bookmarks.id, existing.id)); return false; } await db.insert(bookmarks).values({ userId, sectionId }); return true; }
export async function isBookmarked(userId: string, sectionId: string) { const [row] = await getDatabase().select({ id: bookmarks.id }).from(bookmarks).where(and(eq(bookmarks.userId, userId), eq(bookmarks.sectionId, sectionId))).limit(1); return Boolean(row); }
export async function recordRecentView(userId: string, sectionId: string, revisionId: string) {
  const viewedAt = new Date();
  await getDatabase().insert(recentViews).values({ id: randomUUID(), userId, sectionId, sectionRevisionId: revisionId, viewedAt }).onDuplicateKeyUpdate({
    set: { sectionRevisionId: revisionId, viewedAt },
  });
}
const dashboardSelect = { lawSlug: laws.slug, lawTitle: laws.title, sectionId: sections.id, sectionNumber: sections.sectionNumber, sectionTitle: sections.title };
export async function getUserBookmarks(userId: string) { return getDatabase().select({ ...dashboardSelect, createdAt: bookmarks.createdAt }).from(bookmarks).innerJoin(sections, eq(bookmarks.sectionId, sections.id)).innerJoin(laws, eq(sections.lawId, laws.id)).where(eq(bookmarks.userId, userId)).orderBy(desc(bookmarks.createdAt)); }
export async function getRecentViews(userId: string) { return getDatabase().select({ ...dashboardSelect, viewedAt: recentViews.viewedAt }).from(recentViews).innerJoin(sections, eq(recentViews.sectionId, sections.id)).innerJoin(laws, eq(sections.lawId, laws.id)).where(eq(recentViews.userId, userId)).orderBy(desc(recentViews.viewedAt)).limit(12); }
