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

config({ path: ".env.local", override: false });

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

async function main() {
  const db = getDatabase();
  const [author] = await db.select({ id: users.id }).from(users).limit(1);
  assert(author, "Search integration test needs an existing local user.");

  const marker = randomUUID();
  let lawId: string | undefined;
  const chapterIds: string[] = [];
  const sectionIds: string[] = [];

  try {
    const law = await createLaw({
      title: `Search Act ${marker}`,
      slug: `search-act-${marker}`,
      userId: author.id,
    });
    lawId = law.id;
    const firstChapter = await createChapter({
      lawId,
      chapterNumber: "1",
      title: "Search chapter",
      sortOrder: 1,
      userId: author.id,
    });
    chapterIds.push(firstChapter.id);
    const secondChapter = await createChapter({
      lawId,
      chapterNumber: "2",
      title: "Later search chapter",
      sortOrder: 2,
      userId: author.id,
    });
    chapterIds.push(secondChapter.id);

    const publishSearchSection = async (
      chapterId: string,
      sectionNumber: string,
      sortOrder: number,
      contentText: string,
    ) => {
      const section = await createSection({
        lawId: lawId!,
        chapterId,
        sectionNumber,
        title: `Searchable provision ${sectionNumber}`,
        sortOrder,
        userId: author.id,
      });
      sectionIds.push(section.id);
      const draft = await getDraft(section.id);
      assert(draft, `Initial search-test draft was not created for ${sectionNumber}.`);
      await saveDraft({
        lawId: lawId!,
        sectionId: section.id,
        userId: author.id,
        contentJson: {
          type: "doc",
          content: [{ type: "paragraph", content: [{ type: "text", text: contentText }] }],
        },
      });
      const ready = await getDraft(section.id);
      assert(ready, `Search-test draft was not saved for ${sectionNumber}.`);
      await publishDraft({ sectionId: section.id, revisionId: ready.id, userId: author.id });
      return section;
    };

    const section22 = await publishSearchSection(
      firstChapter.id,
      "22",
      1,
      "An extraordinary compliance obligation and statutoryorder token applies.",
    );
    const section22A = await publishSearchSection(
      firstChapter.id,
      "22A",
      2,
      "An extraordinary compliance obligation and statutoryorder token applies.",
    );
    const section22B = await publishSearchSection(
      firstChapter.id,
      "22B",
      3,
      "An extraordinary compliance obligation and statutoryorder token applies.",
    );
    const section23 = await publishSearchSection(
      firstChapter.id,
      "23",
      4,
      "An extraordinary compliance obligation and statutoryorder token applies.",
    );
    const laterChapterSection = await publishSearchSection(
      secondChapter.id,
      "1",
      1,
      "An extraordinary compliance obligation and statutoryorder token statutoryorder applies.",
    );

    const section = section22A;
    const sectionId = section.id;
    assert(lawId, "Search test law was not created.");
    const statutoryOrder = await searchPublishedLaw("statutoryorder", lawId);
    const matchingSectionIds = statutoryOrder
      .filter((result) => sectionIds.includes(result.sectionId))
      .map((result) => result.sectionId);
    const expectedSectionIds = [
      section22.id,
      section22A.id,
      section22B.id,
      section23.id,
      laterChapterSection.id,
    ];
    assert(
      matchingSectionIds.join(",") === expectedSectionIds.join(","),
      `Search results were not ordered by chapter and statutory section sequence. Got ${matchingSectionIds.join(",")}.`,
    );

    // The remaining assertions exercise the existing metadata, full-text, and
    // published-only search paths against one of the ordered sections.
    const byAct = await searchPublishedLaw(law.title);
    const byNumber = await searchPublishedLaw("22A");
    const byTitle = await searchPublishedLaw("Searchable provision 22A");
    const byContent = await searchPublishedLaw("extraordinary compliance");
    assert(byAct.some((result) => result.sectionId === sectionId), "Act-title search did not return the published section.");
    assert(byNumber.some((result) => result.sectionId === sectionId), "Section-number search did not return Section 22A.");
    assert(byTitle.some((result) => result.sectionId === sectionId), "Section-title search did not return the published section.");
    assert(byContent.some((result) => result.sectionId === sectionId), "FULLTEXT legal-text search did not return the published section.");
    console.log("MySQL search integration checks passed.");
  } finally {
    if (sectionIds.length) {
      await db
        .update(sections)
        .set({ currentPublishedRevisionId: null })
        .where(eq(sections.lawId, lawId!));
      await db.delete(sectionRevisions).where(eq(sectionRevisions.sectionId, sectionIds[0]));
      for (const sectionId of sectionIds.slice(1)) {
        await db.delete(sectionRevisions).where(eq(sectionRevisions.sectionId, sectionId));
      }
      for (const sectionId of sectionIds) {
        await db.delete(sections).where(eq(sections.id, sectionId));
      }
    }
    for (const chapterId of chapterIds) {
      await db.delete(chapters).where(eq(chapters.id, chapterId));
    }
    if (lawId) await db.delete(laws).where(eq(laws.id, lawId));
  }
}

void main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
