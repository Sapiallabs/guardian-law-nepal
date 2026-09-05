import { config } from "dotenv";

import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";

import { getDatabase } from "@/db/client";
import { chapters, laws, sectionRevisions, sections, users } from "@/db/schema";
import {
  createChapter,
  createLaw,
  createSection,
  getDraft,
  publishDraft,
  saveDraft,
} from "@/modules/legal/content";
import { searchPublishedLaw } from "@/modules/legal/search";

config({ path: ".env.local", override: true });

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

async function main() {
  const db = getDatabase();
  const [author] = await db.select({ id: users.id }).from(users).limit(1);
  assert(author, "Search integration test needs an existing local user.");

  const marker = randomUUID();
  let lawId: string | undefined;
  let chapterId: string | undefined;
  let sectionId: string | undefined;

  try {
    const law = await createLaw({
      title: `Search Act ${marker}`,
      slug: `search-act-${marker}`,
      userId: author.id,
    });
    lawId = law.id;
    const chapter = await createChapter({
      lawId,
      chapterNumber: "1",
      title: "Search chapter",
      sortOrder: 1,
      userId: author.id,
    });
    chapterId = chapter.id;
    const section = await createSection({
      lawId,
      chapterId,
      sectionNumber: "22A",
      title: "Searchable inserted provision",
      sortOrder: 1,
      userId: author.id,
    });
    sectionId = section.id;
    const draft = await getDraft(section.id);
    assert(draft, "Initial search-test draft was not created.");
    await saveDraft({
      lawId,
      sectionId,
      userId: author.id,
      contentJson: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text: "An extraordinary compliance obligation applies." }] }],
      },
    });
    const ready = await getDraft(section.id);
    assert(ready, "Search-test draft was not saved.");
    await publishDraft({ sectionId, revisionId: ready.id, userId: author.id });

    const byAct = await searchPublishedLaw(law.title);
    const byNumber = await searchPublishedLaw("22A");
    const byTitle = await searchPublishedLaw("Searchable inserted provision");
    const byContent = await searchPublishedLaw("extraordinary compliance");
    assert(byAct.some((result) => result.sectionId === sectionId), "Act-title search did not return the published section.");
    assert(byNumber.some((result) => result.sectionId === sectionId), "Section-number search did not return Section 22A.");
    assert(byTitle.some((result) => result.sectionId === sectionId), "Section-title search did not return the published section.");
    assert(byContent.some((result) => result.sectionId === sectionId), "FULLTEXT legal-text search did not return the published section.");
    console.log("MySQL search integration checks passed.");
  } finally {
    if (sectionId) {
      await db.update(sections).set({ currentPublishedRevisionId: null }).where(eq(sections.id, sectionId));
      await db.delete(sectionRevisions).where(eq(sectionRevisions.sectionId, sectionId));
      await db.delete(sections).where(eq(sections.id, sectionId));
    }
    if (chapterId) await db.delete(chapters).where(eq(chapters.id, chapterId));
    if (lawId) await db.delete(laws).where(eq(laws.id, lawId));
  }
}

void main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
