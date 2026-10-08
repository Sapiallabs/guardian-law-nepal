import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { eq, inArray } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { chapters, laws, sectionRevisions, sections, users } from "@/db/schema";
import { createChapter, createLaw, createSection, ensureEditableDraft, getCurrentPublishedRevision, getDraft, publishDraft, saveDraft } from "@/modules/legal/content";

config({ path: ".env.local", override: false });

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

async function main() {
  const db = getDatabase();
  const [author] = await db.select({ id: users.id }).from(users).limit(1);
  assert(author, "Publication integration test needs an existing local user.");
  const marker = randomUUID();
  let lawId: string | undefined;
  let chapterId: string | undefined;
  const sectionIds: string[] = [];

  try {
    const law = await createLaw({ title: `Publication verification ${marker}`, slug: `publication-verification-${marker}`, userId: author.id });
    lawId = law.id;
    const chapter = await createChapter({ lawId, chapterNumber: "1", title: "Verification", sortOrder: 1, userId: author.id });
    chapterId = chapter.id;
    const sectionA = await createSection({ lawId, chapterId, sectionNumber: "1", title: "Primary test section", sortOrder: 1, userId: author.id });
    const sectionB = await createSection({ lawId, chapterId, sectionNumber: "2", title: "Cross-section guard", sortOrder: 2, userId: author.id });
    sectionIds.push(sectionA.id, sectionB.id);

    const firstDraft = await getDraft(sectionA.id);
    assert(firstDraft, "Initial draft was not created.");
    const annual = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "A report shall be filed annually." }] }] };
    await saveDraft({ lawId, sectionId: sectionA.id, contentJson: annual, userId: author.id });
    const savedFirst = await getDraft(sectionA.id);
    assert(savedFirst, "Saved draft was not found.");
    await publishDraft({ sectionId: sectionA.id, revisionId: savedFirst.id, userId: author.id, changeNote: "Initial publication" });

    const firstPublished = await getCurrentPublishedRevision(sectionA.id);
    assert(firstPublished?.id === savedFirst.id && firstPublished.publishedAt && firstPublished.publishedBy === author.id, "First publication did not set the current pointer and metadata.");
    await saveDraft({ lawId, sectionId: sectionA.id, contentJson: annual, userId: author.id }).then(() => { throw new Error("Published content unexpectedly accepted a draft save."); }).catch((error) => {
      if (error instanceof Error && error.message === "Published content unexpectedly accepted a draft save.") throw error;
    });

    const secondDraft = await ensureEditableDraft(sectionA.id, author.id);
    const reopenedDraft = await ensureEditableDraft(sectionA.id, author.id);
    assert(secondDraft.id === reopenedDraft.id && secondDraft.revisionNumber === 2 && secondDraft.contentText === firstPublished.contentText, "Editing did not re-use one copied next draft.");
    const quarterly = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "A report shall be filed quarterly." }] }] };
    await saveDraft({ lawId, sectionId: sectionA.id, contentJson: quarterly, userId: author.id });
    const draftIsolation = await getCurrentPublishedRevision(sectionA.id);
    assert(draftIsolation?.contentText === firstPublished.contentText, "Current-law lookup exposed the newer draft.");
    const savedSecond = await getDraft(sectionA.id);
    assert(savedSecond, "Second draft was not found.");
    await publishDraft({ sectionId: sectionA.id, revisionId: savedSecond.id, userId: author.id, revisionReason: "LEGAL_CHANGE" });

    const current = await getCurrentPublishedRevision(sectionA.id);
    const history = await db.select().from(sectionRevisions).where(eq(sectionRevisions.sectionId, sectionA.id));
    assert(current?.id === savedSecond.id && history.length === 2 && history.some((revision) => revision.id === firstPublished.id && revision.contentText === firstPublished.contentText && revision.status === "PUBLISHED"), "Second publication did not preserve the first published revision.");
    await publishDraft({ sectionId: sectionB.id, revisionId: savedSecond.id, userId: author.id }).then(() => { throw new Error("Cross-section publication unexpectedly succeeded."); }).catch((error) => {
      if (error instanceof Error && error.message === "Cross-section publication unexpectedly succeeded.") throw error;
    });
    console.log("Publication integration checks passed.");
  } finally {
    if (sectionIds.length) await db.update(sections).set({ currentPublishedRevisionId: null }).where(inArray(sections.id, sectionIds));
    if (sectionIds.length) await db.delete(sectionRevisions).where(inArray(sectionRevisions.sectionId, sectionIds));
    if (sectionIds.length) await db.delete(sections).where(inArray(sections.id, sectionIds));
    if (chapterId) await db.delete(chapters).where(eq(chapters.id, chapterId));
    if (lawId) await db.delete(laws).where(eq(laws.id, lawId));
  }
}

void main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });
