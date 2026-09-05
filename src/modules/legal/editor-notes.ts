import "server-only";
import { randomUUID } from "node:crypto";
import { and, asc, eq, or, sql } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { getAffectedRows } from "@/db/write-result";
import { editorNotes } from "@/db/schema";
import { extractPlainText } from "./rich-text";

export async function listPublishedEditorNotes(sectionId: string, revisionId: string) { return getDatabase().select().from(editorNotes).where(and(eq(editorNotes.sectionId, sectionId), eq(editorNotes.status, "PUBLISHED"), or(eq(editorNotes.sectionRevisionId, revisionId), sql`${editorNotes.sectionRevisionId} is null`))).orderBy(asc(editorNotes.displayOrder), asc(editorNotes.createdAt)); }
export async function listEditorNotes(sectionId: string) { return getDatabase().select().from(editorNotes).where(eq(editorNotes.sectionId, sectionId)).orderBy(asc(editorNotes.displayOrder), asc(editorNotes.createdAt)); }
export async function createEditorNote(input: { lawId: string; sectionId: string; sectionRevisionId?: string; title?: string; contentJson: unknown; userId: string }) {
  const db = getDatabase();
  const noteId = randomUUID();
  await db.insert(editorNotes).values({ id: noteId, lawId: input.lawId, sectionId: input.sectionId, sectionRevisionId: input.sectionRevisionId || null, title: input.title || null, contentJson: input.contentJson, contentText: extractPlainText(input.contentJson), status: "DRAFT", createdBy: input.userId, updatedBy: input.userId });
  const [note] = await db.select().from(editorNotes).where(eq(editorNotes.id, noteId)).limit(1);
  if (!note) throw new Error("Editor's Note could not be created.");
  return note;
}
export async function publishEditorNote(noteId: string, userId: string) {
  const db = getDatabase();
  return db.transaction(async (tx) => {
    await tx.execute(sql`select id from editor_notes where id = ${noteId} for update`);
    const [draft] = await tx.select({ id: editorNotes.id }).from(editorNotes).where(and(eq(editorNotes.id, noteId), eq(editorNotes.status, "DRAFT"))).limit(1);
    if (!draft) throw new Error("Draft Editor's Note was not found.");
    const published = await tx.update(editorNotes).set({ status: "PUBLISHED", publishedBy: userId, publishedAt: new Date(), updatedBy: userId, updatedAt: new Date() }).where(and(eq(editorNotes.id, noteId), eq(editorNotes.status, "DRAFT")));
    if (getAffectedRows(published) !== 1) throw new Error("Draft Editor's Note was not found.");
    const [note] = await tx.select().from(editorNotes).where(eq(editorNotes.id, noteId)).limit(1);
    if (!note) throw new Error("Draft Editor's Note was not found.");
    return note;
  });
}
export async function updateEditorNote(noteId: string, userId: string, input: { title?: string; contentJson: unknown }) {
  const db = getDatabase();
  const [existing] = await db.select({ id: editorNotes.id }).from(editorNotes).where(eq(editorNotes.id, noteId)).limit(1);
  if (!existing) throw new Error("Editor's Note was not found.");
  const updated = await db.update(editorNotes).set({ title: input.title || null, contentJson: input.contentJson, contentText: extractPlainText(input.contentJson), updatedBy: userId, updatedAt: new Date() }).where(eq(editorNotes.id, noteId));
  if (getAffectedRows(updated) !== 1) throw new Error("Editor's Note was not found.");
  const [note] = await db.select().from(editorNotes).where(eq(editorNotes.id, noteId)).limit(1);
  if (!note) throw new Error("Editor's Note was not found.");
  return note;
}
export async function deleteEditorNote(noteId: string) {
  const db = getDatabase();
  const [existing] = await db.select({ id: editorNotes.id }).from(editorNotes).where(eq(editorNotes.id, noteId)).limit(1);
  if (!existing) throw new Error("Editor's Note was not found.");
  const deleted = await db.delete(editorNotes).where(eq(editorNotes.id, noteId));
  if (getAffectedRows(deleted) !== 1) throw new Error("Editor's Note was not found.");
}
