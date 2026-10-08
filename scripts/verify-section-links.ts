import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { and, eq, inArray, or } from "drizzle-orm";

import { getDatabase } from "@/db/client";
import {
  chapters,
  laws,
  sectionLinks,
  sectionRevisions,
  sections,
  users,
} from "@/db/schema";
import {
  createSectionLink,
  listPublishedSectionLinks,
  listSectionLinks,
  removeSectionLink,
  updateSectionLink,
} from "@/modules/legal/amendments";
import {
  createChapter,
  createLaw,
  createSection,
  getDraft,
  publishDraft,
  saveDraft,
  updateSection,
} from "@/modules/legal/content";

config({ path: ".env.local", override: false });

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

async function expectRejected(
  action: () => Promise<unknown>,
  expectedMessage: string,
) {
  let thrown: unknown;
  try {
    await action();
  } catch (error) {
    thrown = error;
  }
  assert(thrown instanceof Error, "Expected the link operation to be rejected.");
  assert(
    thrown.message.includes(expectedMessage),
    `Expected “${expectedMessage}”, received “${thrown.message}”.`,
  );
}

function documentWith(text: string) {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

async function publishSection(
  lawId: string,
  sectionId: string,
  userId: string,
  contentText: string,
) {
  const draft = await getDraft(sectionId);
  assert(draft, "Expected a newly created section to have a draft.");
  await saveDraft({
    lawId,
    sectionId,
    contentJson: documentWith(contentText),
    userId,
  });
  const ready = await getDraft(sectionId);
  assert(ready, "Expected a saved section draft.");
  await publishDraft({ sectionId, revisionId: ready.id, userId });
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
    const sourceLaw = await createLaw({
      title: `Link source ${marker}`,
      slug: `link-source-${marker}`,
      userId: author.id,
    });
    const targetLaw = await createLaw({
      title: `Link target ${marker}`,
      slug: `link-target-${marker}`,
      instrumentType: "RULE",
      provisionLabel: "Rule",
      userId: author.id,
    });
    const draftLaw = await createLaw({
      title: `Draft target ${marker}`,
      slug: `draft-target-${marker}`,
      instrumentType: "DIRECTIVE",
      provisionLabel: "Directive",
      userId: author.id,
    });
    lawIds.push(sourceLaw.id, targetLaw.id, draftLaw.id);

    const sourceChapter = await createChapter({
      lawId: sourceLaw.id,
      chapterNumber: "1",
      title: "Source",
      sortOrder: 1,
      userId: author.id,
    });
    const targetChapter = await createChapter({
      lawId: targetLaw.id,
      chapterNumber: "1",
      title: "Target",
      sortOrder: 1,
      userId: author.id,
    });
    const draftChapter = await createChapter({
      lawId: draftLaw.id,
      chapterNumber: "1",
      title: "Draft target",
      sortOrder: 1,
      userId: author.id,
    });
    chapterIds.push(sourceChapter.id, targetChapter.id, draftChapter.id);

    const sourceSection = await createSection({
      lawId: sourceLaw.id,
      chapterId: sourceChapter.id,
      sectionNumber: "1",
      title: "Source provision",
      sortOrder: 1,
      userId: author.id,
    });
    const targetSection = await createSection({
      lawId: targetLaw.id,
      chapterId: targetChapter.id,
      sectionNumber: "9",
      title: "Target provision",
      sortOrder: 1,
      userId: author.id,
    });
    const draftSection = await createSection({
      lawId: draftLaw.id,
      chapterId: draftChapter.id,
      sectionNumber: "4",
      title: "Unpublished provision",
      sortOrder: 1,
      userId: author.id,
    });
    sectionIds.push(sourceSection.id, targetSection.id, draftSection.id);

    await publishSection(sourceLaw.id, sourceSection.id, author.id, "Published source text.");
    await publishSection(targetLaw.id, targetSection.id, author.id, "Published target text.");

    const link = await createSectionLink({
      sourceSectionId: sourceSection.id,
      targetSectionId: targetSection.id,
      linkText: "Registration procedure",
      editorDescription: "Check the companion rule.",
      userId: author.id,
    });
    assert(link.relationshipType === "SEE_ALSO", "New links must be stored as See also.");

    const storedRows = await db
      .select({ id: sectionLinks.id })
      .from(sectionLinks)
      .where(
        or(
          and(
            eq(sectionLinks.sourceSectionId, sourceSection.id),
            eq(sectionLinks.targetSectionId, targetSection.id),
          ),
          and(
            eq(sectionLinks.sourceSectionId, targetSection.id),
            eq(sectionLinks.targetSectionId, sourceSection.id),
          ),
        ),
      );
    assert(storedRows.length === 1, "A See also relationship must have one stored row.");

    const sourceLinks = await listSectionLinks(sourceSection.id);
    const targetLinks = await listSectionLinks(targetSection.id);
    assert(
      sourceLinks.length === 1 && sourceLinks[0].target.id === targetSection.id,
      "The source provision did not resolve its linked target.",
    );
    assert(
      targetLinks.length === 1 && targetLinks[0].target.id === sourceSection.id,
      "The target provision did not receive an automatic backlink.",
    );
    assert(
      sourceLinks[0].link.id === targetLinks[0].link.id,
      "The two reader directions must resolve the same stored relationship.",
    );

    const publishedSourceLinks = await listPublishedSectionLinks(sourceSection.id);
    const publishedTargetLinks = await listPublishedSectionLinks(targetSection.id);
    assert(
      publishedSourceLinks.length === 1 && publishedTargetLinks.length === 1,
      "Published reader links did not resolve from both directions.",
    );

    await expectRejected(
      () => createSectionLink({ sourceSectionId: sourceSection.id, targetSectionId: targetSection.id, linkText: "Duplicate", userId: author.id }),
      "already linked",
    );
    await expectRejected(
      () => createSectionLink({ sourceSectionId: targetSection.id, targetSectionId: sourceSection.id, linkText: "Reverse duplicate", userId: author.id }),
      "already linked",
    );
    await expectRejected(
      () => createSectionLink({ sourceSectionId: sourceSection.id, targetSectionId: sourceSection.id, linkText: "Self", userId: author.id }),
      "cannot link to itself",
    );

    await updateSectionLink({
      id: link.id,
      sourceSectionId: targetSection.id,
      linkText: "Updated registration procedure",
      editorDescription: "Updated from the backlink side.",
    });
    const updatedFromSource = await listSectionLinks(sourceSection.id);
    const updatedFromTarget = await listSectionLinks(targetSection.id);
    assert(
      updatedFromSource[0]?.link.linkText === "Updated registration procedure" &&
        updatedFromTarget[0]?.link.editorDescription === "Updated from the backlink side.",
      "Link metadata was not shared by both reader directions.",
    );

    await updateSection({
      id: targetSection.id,
      lawId: targetLaw.id,
      sectionNumber: "10",
      title: "Renumbered target provision",
      changedByUserId: author.id,
    });
    const afterRenumber = await listSectionLinks(sourceSection.id);
    assert(
      afterRenumber[0]?.target.id === targetSection.id &&
        afterRenumber[0]?.target.sectionNumber === "10",
      "Renumbering changed the permanent section-link identity.",
    );

    await createSectionLink({
      sourceSectionId: sourceSection.id,
      targetSectionId: draftSection.id,
      linkText: "Prepared draft reference",
      userId: author.id,
    });
    const allSourceLinks = await listSectionLinks(sourceSection.id);
    const publicSourceLinks = await listPublishedSectionLinks(sourceSection.id);
    assert(allSourceLinks.length === 2, "Admin link listing should retain a draft target.");
    assert(
      publicSourceLinks.length === 1 && publicSourceLinks[0].target.id === targetSection.id,
      "A draft target leaked into the published reader links.",
    );

    await removeSectionLink(link.id, targetSection.id);
    const sourceAfterRemoval = await listSectionLinks(sourceSection.id);
    const targetAfterRemoval = await listSectionLinks(targetSection.id);
    assert(
      !sourceAfterRemoval.some((row) => row.target.id === targetSection.id) &&
        targetAfterRemoval.length === 0,
      "Removing one relationship did not remove its automatic backlink display.",
    );
    assert(
      (await listPublishedSectionLinks(sourceSection.id)).length === 0,
      "The removed relationship remained in the published reader links.",
    );

    console.log("Section-link integration checks passed.");
  } finally {
    if (sectionIds.length) {
      await db
        .delete(sectionLinks)
        .where(
          or(
            inArray(sectionLinks.sourceSectionId, sectionIds),
            inArray(sectionLinks.targetSectionId, sectionIds),
          ),
        );
      await db
        .update(sections)
        .set({ currentPublishedRevisionId: null })
        .where(inArray(sections.id, sectionIds));
      await db
        .delete(sectionRevisions)
        .where(inArray(sectionRevisions.sectionId, sectionIds));
      await db.delete(sections).where(inArray(sections.id, sectionIds));
    }
    if (chapterIds.length) {
      await db.delete(chapters).where(inArray(chapters.id, chapterIds));
    }
    if (lawIds.length) await db.delete(laws).where(inArray(laws.id, lawIds));
  }
}

void main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
