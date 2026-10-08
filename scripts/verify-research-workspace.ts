import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { annotations, chapters, laws, recentViews, bookmarks, sectionRevisions, sections, users } from "@/db/schema";
import { createChapter, createLaw, createSection, ensureEditableDraft, getDraft, publishDraft, saveDraft } from "@/modules/legal/content";
import { getPublishedSection } from "@/modules/legal/reader";
import { findReaderSearchMatches } from "@/modules/legal/reader-search";
import { searchPublishedLaw } from "@/modules/legal/search";
import { createAnnotation, getRecentViews, getUserAnnotationsForRevision, getUserBookmarks, recordRecentView, toggleBookmark, updateUserAnnotationComment } from "@/modules/legal/workspace";

config({ path: ".env.local", override: false });

function assert(value: unknown, message: string): asserts value { if (!value) throw new Error(message); }
async function main() {
  const db = getDatabase(); const marker = randomUUID(); const [userA] = await db.select({ id: users.id }).from(users).limit(1); assert(userA, "Requires a local user.");
  let lawId: string | undefined; let chapterId: string | undefined; let userBId: string | undefined; const sectionIds: string[] = [];
  try {
    userBId = randomUUID();
    await db.insert(users).values({ id: userBId, name: "Privacy test user", email: `privacy-${marker}@example.test` });
    const law = await createLaw({ title: `Research verification ${marker}`, slug: `research-verification-${marker}`, userId: userA.id }); lawId = law.id;
    const chapter = await createChapter({ lawId, chapterNumber: "1", title: "Test", sortOrder: 1, userId: userA.id }); chapterId = chapter.id;
    const section = await createSection({ lawId, chapterId, sectionNumber: "99", title: "Published research text", sortOrder: 1, userId: userA.id }); sectionIds.push(section.id);
    const draft = await getDraft(section.id); assert(draft, "Initial draft missing.");
    const currentJson = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Published annual compliance requirement." }] }] };
    await saveDraft({ lawId, sectionId: section.id, contentJson: currentJson, userId: userA.id }); const ready = await getDraft(section.id); assert(ready, "Draft missing after save."); await publishDraft({ sectionId: section.id, revisionId: ready.id, userId: userA.id });
    const historical = ready.id; const newDraft = await ensureEditableDraft(section.id, userA.id); const draftJson = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Secret quarterly draft wording." }] }] }; await saveDraft({ lawId, sectionId: section.id, contentJson: draftJson, userId: userA.id });
    const current = await getPublishedSection(law.slug, section.id); assert(current?.revision.id === historical && current.revision.contentText.includes("annual"), "Reader selected draft instead of current published revision."); assert(current, "Current published reader content is missing.");
    assert(findReaderSearchMatches(current.revision.contentJson, { exactPhrase: false, query: "annual compliance", terms: ["annual", "compliance"] }).length === 2, "Reader search context did not match the current published content.");
    assert(findReaderSearchMatches(current.revision.contentJson, { exactPhrase: false, query: "quarterly draft", terms: ["quarterly", "draft"] }).length === 0, "Reader search context leaked later draft text.");
    const publishedSearch = await searchPublishedLaw("annual compliance"); const draftSearch = await searchPublishedLaw("quarterly draft"); assert(publishedSearch.some((item) => item.sectionId === section.id), "Search did not return published content."); assert(!draftSearch.some((item) => item.sectionId === section.id), "Search leaked draft content.");
    await createAnnotation({ userId: userA.id, sectionId: section.id, revisionId: historical, selectedText: "annual compliance", anchor: { start: 10, end: 27 }, noteContent: "Private note" });
    assert(userBId, "Privacy test user was not created.");
    const ownerHighlights = await getUserAnnotationsForRevision(userA.id, historical); assert(ownerHighlights.length === 1 && (await getUserAnnotationsForRevision(userBId, historical)).length === 0, "Annotation ownership was not isolated.");
    const annotationStateBeforeSearch = JSON.stringify(ownerHighlights.map((annotation) => ({ id: annotation.id, anchor: annotation.anchor, comments: annotation.comments.map((comment) => comment.id) })));
    findReaderSearchMatches(current.revision.contentJson, { exactPhrase: false, query: "annual compliance", terms: ["annual", "compliance"] });
    const annotationStateAfterSearch = JSON.stringify((await getUserAnnotationsForRevision(userA.id, historical)).map((annotation) => ({ id: annotation.id, anchor: annotation.anchor, comments: annotation.comments.map((comment) => comment.id) })));
    assert(annotationStateBeforeSearch === annotationStateAfterSearch, "Temporary reader search mutated private annotations.");
    const commentId = ownerHighlights[0].comments[0]?.id; assert(commentId, "Annotation comment was not created.");
    await updateUserAnnotationComment(userBId, commentId, "intrusion").then(() => { throw new Error("Cross-user annotation update succeeded."); }).catch((error: unknown) => { if (error instanceof Error && error.message.includes("Cross-user")) throw error; });
    assert(await toggleBookmark(userA.id, section.id), "Bookmark creation failed."); assert(!(await toggleBookmark(userA.id, section.id)) && !(await getUserBookmarks(userA.id)).some((bookmark) => bookmark.sectionId === section.id), "Bookmark toggle was not idempotent."); await toggleBookmark(userA.id, section.id);
    await recordRecentView(userA.id, section.id, historical); await recordRecentView(userA.id, section.id, historical); assert((await getRecentViews(userA.id)).filter((item) => item.sectionId === section.id).length === 1, "Recent views were duplicated.");
    assert(newDraft.revisionNumber === 2, "Expected one later draft revision."); console.log("Research workspace integration checks passed.");
  } finally { if (sectionIds.length) { await db.delete(annotations).where(inArray(annotations.sectionId, sectionIds)); await db.delete(bookmarks).where(inArray(bookmarks.sectionId, sectionIds)); await db.delete(recentViews).where(inArray(recentViews.sectionId, sectionIds)); await db.update(sections).set({ currentPublishedRevisionId: null }).where(inArray(sections.id, sectionIds)); await db.delete(sectionRevisions).where(inArray(sectionRevisions.sectionId, sectionIds)); await db.delete(sections).where(inArray(sections.id, sectionIds)); } if (chapterId) await db.delete(chapters).where(eq(chapters.id, chapterId)); if (lawId) await db.delete(laws).where(eq(laws.id, lawId)); if (userBId) await db.delete(users).where(eq(users.id, userBId)); }
}
void main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });
