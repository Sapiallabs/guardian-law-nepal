import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { inArray } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { chapters, laws, sectionLinks, sectionRevisions, sections, users } from "@/db/schema";
import { createSectionLink, listSectionLinks } from "@/modules/legal/amendments";
import { createChapter, createLaw, createSection } from "@/modules/legal/content";

config({ path: ".env.local", override: true });

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

async function main() {
  const db = getDatabase();
  const [author] = await db.select({ id: users.id }).from(users).limit(1);
  assert(author, "Section-link integration test needs an existing local user.");
  const marker = randomUUID();
  const lawIds: string[] = [];
  const chapterIds: string[] = [];
  const sectionIds: string[] = [];

  try {
    const sourceLaw = await createLaw({ title: `Link source ${marker}`, slug: `link-source-${marker}`, userId: author.id });
    const targetLaw = await createLaw({ title: `Link target ${marker}`, slug: `link-target-${marker}`, userId: author.id });
    lawIds.push(sourceLaw.id, targetLaw.id);
    const sourceChapter = await createChapter({ lawId: sourceLaw.id, chapterNumber: "1", title: "Source", sortOrder: 1, userId: author.id });
    const targetChapter = await createChapter({ lawId: targetLaw.id, chapterNumber: "1", title: "Target", sortOrder: 1, userId: author.id });
    chapterIds.push(sourceChapter.id, targetChapter.id);
    const sourceSection = await createSection({ lawId: sourceLaw.id, chapterId: sourceChapter.id, sectionNumber: "1", title: "Source provision", sortOrder: 1, userId: author.id });
    const targetSection = await createSection({ lawId: targetLaw.id, chapterId: targetChapter.id, sectionNumber: "9", title: "Target provision", sortOrder: 1, userId: author.id });
    sectionIds.push(sourceSection.id, targetSection.id);

    await createSectionLink({ sourceSectionId: sourceSection.id, targetSectionId: targetSection.id, linkText: "See target provision", userId: author.id });
    const links = await listSectionLinks(sourceSection.id);
    assert(links.length === 1, "Expected the related provision to be stored.");
    assert(links[0].target.id === targetSection.id && links[0].targetLaw.slug === targetLaw.slug, "Related provision did not retain its cross-Act target route data.");
    await createSectionLink({ sourceSectionId: sourceSection.id, targetSectionId: sourceSection.id, linkText: "Invalid", userId: author.id }).then(() => { throw new Error("Self link unexpectedly succeeded."); }).catch((error: unknown) => { if (error instanceof Error && error.message === "Self link unexpectedly succeeded.") throw error; });
    console.log("Section-link integration checks passed.");
  } finally {
    if (sectionIds.length) await db.delete(sectionLinks).where(inArray(sectionLinks.sourceSectionId, sectionIds));
    if (sectionIds.length) await db.update(sections).set({ currentPublishedRevisionId: null }).where(inArray(sections.id, sectionIds));
    if (sectionIds.length) await db.delete(sectionRevisions).where(inArray(sectionRevisions.sectionId, sectionIds));
    if (sectionIds.length) await db.delete(sections).where(inArray(sections.id, sectionIds));
    if (chapterIds.length) await db.delete(chapters).where(inArray(chapters.id, chapterIds));
    if (lawIds.length) await db.delete(laws).where(inArray(laws.id, lawIds));
  }
}

void main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });
