import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { and, asc, eq, inArray, or } from "drizzle-orm";

import { getDatabase } from "@/db/client";
import {
  annotations,
  bookmarks,
  chapters,
  laws,
  sectionLinks,
  sectionReorderAuditEvents,
  sectionRevisions,
  sections,
  users,
} from "@/db/schema";
import { createSectionLink } from "@/modules/legal/amendments";
import {
  createChapter,
  createLaw,
  createSection,
  getCurrentPublishedRevision,
  getDraft,
  publishDraft,
  saveDraft,
  updateSection,
} from "@/modules/legal/content";
import {
  parseSectionPosition,
  planSectionReposition,
  type SectionPlacement,
} from "@/modules/legal/section-repositioning";
import { createAnnotation, toggleBookmark } from "@/modules/legal/workspace";

config({ path: ".env.local", override: false });

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

const documentWith = (text: string) => ({
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [{ type: "text", text }],
    },
  ],
});

async function expectRejected(
  action: () => Promise<unknown>,
  expectedMessage: string,
  failureMessage: string,
) {
  let thrown: unknown;
  try {
    await action();
  } catch (error) {
    thrown = error;
  }
  assert(thrown instanceof Error, `${failureMessage} unexpectedly succeeded.`);
  assert(
    thrown.message.includes(expectedMessage),
    `${failureMessage} returned an unexpected error: ${thrown.message}`,
  );
}

function orderFingerprint(
  rows: Array<{ id: string; sortOrder: number }>,
) {
  return rows.map((row) => `${row.id}:${row.sortOrder}`).join("|");
}

function assertOrder(
  rows: Array<{ sectionNumber: string; sortOrder: number }>,
  numbers: string[],
) {
  assert(
    rows.map((row) => row.sectionNumber).join(",") === numbers.join(","),
    `Expected section order ${numbers.join(", ")}, received ${rows.map((row) => row.sectionNumber).join(", ")}.`,
  );
  assert(
    rows.every((row, index) => row.sortOrder === index + 1),
    `Expected normalized sort orders 1 through ${rows.length}, received ${rows.map((row) => row.sortOrder).join(", ")}.`,
  );
}

type ReorderMetadata = {
  moved_section: {
    id: string;
    old_sort_order: number;
    new_sort_order: number;
    old_position: number;
    new_position: number;
  };
  affected_sections: Array<{
    id: string;
    section_number: string | null;
    old_sort_order: number;
    new_sort_order: number;
    old_position: number;
    new_position: number;
  }>;
};

function readReorderMetadata(value: unknown): ReorderMetadata {
  const metadata = typeof value === "string" ? JSON.parse(value) : value;
  assert(
    metadata && typeof metadata === "object",
    "Reorder audit metadata was not stored as an object.",
  );
  const candidate = metadata as Partial<ReorderMetadata>;
  assert(
    candidate.moved_section && Array.isArray(candidate.affected_sections),
    "Reorder audit metadata is incomplete.",
  );
  return candidate as ReorderMetadata;
}

async function main() {
  const db = getDatabase();
  const [author] = await db.select({ id: users.id }).from(users).limit(1);
  assert(author, "Section-repositioning integration test needs an existing local user.");

  const marker = randomUUID();
  let lawId: string | undefined;
  const chapterIds: string[] = [];
  const sectionIds: string[] = [];

  const loadChapterSections = (chapterId: string) =>
    db
      .select()
      .from(sections)
      .where(eq(sections.chapterId, chapterId))
      .orderBy(asc(sections.sortOrder), asc(sections.createdAt), asc(sections.id));
  const loadAuditEvents = (id: string) =>
    db
      .select()
      .from(sectionReorderAuditEvents)
      .where(eq(sectionReorderAuditEvents.lawId, id))
      .orderBy(
        asc(sectionReorderAuditEvents.changedAt),
        asc(sectionReorderAuditEvents.id),
      );

  try {
    const law = await createLaw({
      title: `Section repositioning ${marker}`,
      slug: `section-repositioning-${marker}`,
      userId: author.id,
    });
    lawId = law.id;

    const mainChapter = await createChapter({
      lawId,
      chapterNumber: "1",
      title: "Primary placement checks",
      sortOrder: 1,
      userId: author.id,
    });
    const otherChapter = await createChapter({
      lawId,
      chapterNumber: "2",
      title: "Cross-chapter guard",
      sortOrder: 2,
      userId: author.id,
    });
    const normalizationChapter = await createChapter({
      lawId,
      chapterNumber: "3",
      title: "Normalization checks",
      sortOrder: 3,
      userId: author.id,
    });
    chapterIds.push(mainChapter.id, otherChapter.id, normalizationChapter.id);

    const section6 = await createSection({
      lawId,
      chapterId: mainChapter.id,
      sectionNumber: "6",
      title: "Six",
      sortOrder: 1,
      userId: author.id,
    });
    const section8 = await createSection({
      lawId,
      chapterId: mainChapter.id,
      sectionNumber: "8",
      title: "Eight",
      sortOrder: 2,
      userId: author.id,
    });
    const section7 = await createSection({
      lawId,
      chapterId: mainChapter.id,
      sectionNumber: "7",
      title: "Seven",
      sortOrder: 3,
      userId: author.id,
    });
    const crossChapterSection = await createSection({
      lawId,
      chapterId: otherChapter.id,
      sectionNumber: "X",
      title: "Other chapter section",
      sortOrder: 1,
      userId: author.id,
    });
    sectionIds.push(
      section6.id,
      section8.id,
      section7.id,
      crossChapterSection.id,
    );

    const firstDraft = await getDraft(section7.id);
    assert(firstDraft, "Section 7 initial draft was not created.");
    await saveDraft({
      lawId,
      sectionId: section7.id,
      contentJson: documentWith("Section seven published text."),
      userId: author.id,
    });
    const readyDraft = await getDraft(section7.id);
    assert(readyDraft, "Section 7 draft was not saved.");
    await publishDraft({
      sectionId: section7.id,
      revisionId: readyDraft.id,
      userId: author.id,
    });
    const currentRevision = await getCurrentPublishedRevision(section7.id);
    assert(currentRevision, "Section 7 current published revision was not set.");

    const annotation = await createAnnotation({
      userId: author.id,
      sectionId: section7.id,
      revisionId: currentRevision.id,
      selectedText: "Section seven",
      anchor: { start: 0, end: 13 },
      noteContent: "Repositioning must preserve this private annotation.",
    });
    assert(
      await toggleBookmark(author.id, section7.id),
      "Section 7 bookmark was not created.",
    );
    const link = await createSectionLink({
      sourceSectionId: section7.id,
      targetSectionId: section6.id,
      linkText: "See Section 6",
      userId: author.id,
    });

    assertOrder(await loadChapterSections(mainChapter.id), ["6", "8", "7"]);
    const [beforeMovedSection] = await db
      .select()
      .from(sections)
      .where(eq(sections.id, section7.id))
      .limit(1);
    const [beforeAnnotation] = await db
      .select()
      .from(annotations)
      .where(eq(annotations.id, annotation.id))
      .limit(1);
    const [beforeBookmark] = await db
      .select()
      .from(bookmarks)
      .where(
        and(
          eq(bookmarks.userId, author.id),
          eq(bookmarks.sectionId, section7.id),
        ),
      )
      .limit(1);
    const [beforeLink] = await db
      .select()
      .from(sectionLinks)
      .where(eq(sectionLinks.id, link.id))
      .limit(1);
    assert(
      beforeMovedSection && beforeAnnotation && beforeBookmark && beforeLink,
      "Section dependencies were not prepared for preservation checks.",
    );

    const initialAuditCount = (await loadAuditEvents(lawId)).length;
    await updateSection({
      id: section7.id,
      lawId,
      sectionNumber: section7.sectionNumber,
      title: section7.title,
      placement: { kind: "AFTER", targetSectionId: section6.id },
      changedByUserId: author.id,
    });
    assertOrder(await loadChapterSections(mainChapter.id), ["6", "7", "8"]);

    const [afterMovedSection] = await db
      .select()
      .from(sections)
      .where(eq(sections.id, section7.id))
      .limit(1);
    const [afterAnnotation] = await db
      .select()
      .from(annotations)
      .where(eq(annotations.id, annotation.id))
      .limit(1);
    const [afterBookmark] = await db
      .select()
      .from(bookmarks)
      .where(eq(bookmarks.id, beforeBookmark.id))
      .limit(1);
    const [afterLink] = await db
      .select()
      .from(sectionLinks)
      .where(eq(sectionLinks.id, link.id))
      .limit(1);
    assert(afterMovedSection, "Moved section disappeared.");
    assert(
      afterMovedSection.id === beforeMovedSection.id &&
        afterMovedSection.sectionNumber === beforeMovedSection.sectionNumber &&
        afterMovedSection.currentPublishedRevisionId ===
          beforeMovedSection.currentPublishedRevisionId,
      "Repositioning changed a permanent section identity, number, or current revision.",
    );
    assert(
      afterAnnotation?.id === beforeAnnotation.id &&
        afterAnnotation.sectionId === beforeAnnotation.sectionId &&
        afterAnnotation.sectionRevisionId === beforeAnnotation.sectionRevisionId,
      "Repositioning did not preserve the annotation relationship.",
    );
    assert(
      afterBookmark?.id === beforeBookmark.id &&
        afterBookmark.sectionId === beforeBookmark.sectionId,
      "Repositioning did not preserve the bookmark relationship.",
    );
    assert(
      afterLink?.id === beforeLink.id &&
        afterLink.sourceSectionId === beforeLink.sourceSectionId &&
        afterLink.targetSectionId === beforeLink.targetSectionId,
      "Repositioning did not preserve the section-link relationship.",
    );

    const afterFirstMoveEvents = await loadAuditEvents(lawId);
    assert(
      afterFirstMoveEvents.length === initialAuditCount + 1,
      "A successful reposition did not create exactly one audit event.",
    );
    const firstMoveAudit = afterFirstMoveEvents.find(
      (event) =>
        event.sectionId === section7.id &&
        event.placement === "AFTER" &&
        event.targetSectionId === section6.id,
    );
    assert(firstMoveAudit, "The Section 7 after Section 6 audit event is missing.");
    assert(
      firstMoveAudit.action === "SECTION_REORDERED" &&
        firstMoveAudit.lawId === lawId &&
        firstMoveAudit.chapterId === mainChapter.id &&
        firstMoveAudit.sectionNumber === "7" &&
        firstMoveAudit.oldSortOrder === 3 &&
        firstMoveAudit.newSortOrder === 2 &&
        firstMoveAudit.targetSectionNumber === "6" &&
        firstMoveAudit.changedByUserId === author.id &&
        firstMoveAudit.changedAt instanceof Date,
      "The Section 7 reorder audit event has incorrect actor or placement metadata.",
    );
    const firstMoveMetadata = readReorderMetadata(firstMoveAudit.metadata);
    assert(
      firstMoveMetadata.moved_section.id === section7.id &&
        firstMoveMetadata.moved_section.old_position === 3 &&
        firstMoveMetadata.moved_section.new_position === 2,
      "The reorder audit moved-section metadata is incomplete.",
    );
    const affectedById = new Map(
      firstMoveMetadata.affected_sections.map((affected) => [
        affected.id,
        affected,
      ]),
    );
    assert(
      affectedById.get(section7.id)?.old_sort_order === 3 &&
        affectedById.get(section7.id)?.new_sort_order === 2 &&
        affectedById.get(section8.id)?.old_sort_order === 2 &&
        affectedById.get(section8.id)?.new_sort_order === 3,
      "The reorder audit does not identify every affected section.",
    );

    await updateSection({
      id: section8.id,
      lawId,
      sectionNumber: section8.sectionNumber,
      title: section8.title,
      placement: { kind: "BEGINNING" },
      changedByUserId: author.id,
    });
    assertOrder(await loadChapterSections(mainChapter.id), ["8", "6", "7"]);
    await updateSection({
      id: section6.id,
      lawId,
      sectionNumber: section6.sectionNumber,
      title: section6.title,
      placement: { kind: "BEFORE", targetSectionId: section8.id },
      changedByUserId: author.id,
    });
    assertOrder(await loadChapterSections(mainChapter.id), ["6", "8", "7"]);
    const beforeMoveAudit = (await loadAuditEvents(lawId)).find(
      (event) =>
        event.action === "SECTION_REORDERED" &&
        event.sectionId === section6.id &&
        event.placement === "BEFORE" &&
        event.targetSectionId === section8.id,
    );
    assert(
      beforeMoveAudit &&
        beforeMoveAudit.lawId === lawId &&
        beforeMoveAudit.chapterId === mainChapter.id &&
        beforeMoveAudit.sectionNumber === "6" &&
        beforeMoveAudit.targetSectionNumber === "8" &&
        beforeMoveAudit.changedByUserId === author.id &&
        beforeMoveAudit.oldSortOrder === 2 &&
        beforeMoveAudit.newSortOrder === 1,
      "The Section 6 before Section 8 audit event is missing or incomplete.",
    );
    await updateSection({
      id: section6.id,
      lawId,
      sectionNumber: section6.sectionNumber,
      title: section6.title,
      placement: { kind: "END" },
      changedByUserId: author.id,
    });
    assertOrder(await loadChapterSections(mainChapter.id), ["8", "7", "6"]);

    const rejectedOrder = orderFingerprint(
      await loadChapterSections(mainChapter.id),
    );
    const rejectedAuditCount = (await loadAuditEvents(lawId)).length;
    await expectRejected(
      () =>
        updateSection({
          id: section7.id,
          lawId: law.id,
          sectionNumber: section7.sectionNumber,
          title: section7.title,
          placement: {
            kind: "AFTER",
            targetSectionId: crossChapterSection.id,
          },
          changedByUserId: author.id,
        }),
      "same chapter",
      "Cross-chapter repositioning",
    );
    assert(
      orderFingerprint(await loadChapterSections(mainChapter.id)) === rejectedOrder &&
        (await loadAuditEvents(lawId)).length === rejectedAuditCount,
      "Cross-chapter rejection changed section order or audit history.",
    );
    await expectRejected(
      () =>
        updateSection({
          id: section7.id,
          lawId: law.id,
          sectionNumber: section7.sectionNumber,
          title: section7.title,
          placement: { kind: "BEFORE", targetSectionId: section7.id },
          changedByUserId: author.id,
        }),
      "relative to itself",
      "Self repositioning",
    );
    assert(
      orderFingerprint(await loadChapterSections(mainChapter.id)) === rejectedOrder &&
        (await loadAuditEvents(lawId)).length === rejectedAuditCount,
      "Self-position rejection changed section order or audit history.",
    );
    const [beforeForgedRenumber] = await db
      .select({ sectionNumber: sections.sectionNumber })
      .from(sections)
      .where(eq(sections.id, section7.id))
      .limit(1);
    assert(beforeForgedRenumber, "Section 7 was not found before forged renumbering.");
    await expectRejected(
      () =>
        updateSection({
          id: section7.id,
          lawId: law.id,
          sectionNumber: "7A-forged",
          title: section7.title,
          placement: { kind: "AFTER", targetSectionId: section6.id },
          changedByUserId: author.id,
        }),
      "separately from repositioning",
      "Forged combined reorder and statutory renumber",
    );
    const [afterForgedRenumber] = await db
      .select({ sectionNumber: sections.sectionNumber })
      .from(sections)
      .where(eq(sections.id, section7.id))
      .limit(1);
    assert(
      afterForgedRenumber?.sectionNumber === beforeForgedRenumber.sectionNumber &&
        orderFingerprint(await loadChapterSections(mainChapter.id)) === rejectedOrder &&
        (await loadAuditEvents(lawId)).length === rejectedAuditCount,
      "Forged combined reorder and renumber changed section data, order, or audit history.",
    );

    await expectRejected(
      async () => parseSectionPosition("AFTER:not-a-uuid"),
      "invalid",
      "Malformed placement parsing",
    );
    await expectRejected(
      async () =>
        planSectionReposition(
          await loadChapterSections(mainChapter.id),
          section7.id,
          {
            kind: "AFTER",
            targetSectionId: "not-a-uuid",
          } as unknown as SectionPlacement,
        ),
      "invalid",
      "Malformed placement helper validation",
    );
    await expectRejected(
      () =>
        updateSection({
          id: section7.id,
          lawId: law.id,
          sectionNumber: section7.sectionNumber,
          title: section7.title,
          placement: {
            kind: "AFTER",
            targetSectionId: "not-a-uuid",
          } as unknown as SectionPlacement,
          changedByUserId: author.id,
        }),
      "invalid",
      "Malformed placement update",
    );
    assert(
      orderFingerprint(await loadChapterSections(mainChapter.id)) === rejectedOrder &&
        (await loadAuditEvents(lawId)).length === rejectedAuditCount,
      "Malformed placement rejection changed section order or audit history.",
    );

    const duplicateOne = await createSection({
      lawId,
      chapterId: normalizationChapter.id,
      sectionNumber: "D1",
      title: "Duplicate one",
      sortOrder: 1,
      userId: author.id,
    });
    const duplicateTwo = await createSection({
      lawId,
      chapterId: normalizationChapter.id,
      sectionNumber: "D2",
      title: "Duplicate two",
      sortOrder: 1,
      userId: author.id,
    });
    const gapped = await createSection({
      lawId,
      chapterId: normalizationChapter.id,
      sectionNumber: "D3",
      title: "Gapped",
      sortOrder: 99,
      userId: author.id,
    });
    sectionIds.push(duplicateOne.id, duplicateTwo.id, gapped.id);

    const duplicateAndGappedBefore = await loadChapterSections(
      normalizationChapter.id,
    );
    assert(
      new Set(duplicateAndGappedBefore.map((section) => section.sortOrder)).size <
        duplicateAndGappedBefore.length &&
        duplicateAndGappedBefore.some((section) => section.sortOrder === 99),
      "Normalization fixture does not contain duplicate and gapped sort orders.",
    );
    const expectedNormalizedIds = [
      gapped.id,
      ...duplicateAndGappedBefore
        .filter((section) => section.id !== gapped.id)
        .map((section) => section.id),
    ];
    await updateSection({
      id: gapped.id,
      lawId,
      sectionNumber: gapped.sectionNumber,
      title: gapped.title,
      placement: { kind: "BEGINNING" },
      changedByUserId: author.id,
    });
    const normalized = await loadChapterSections(normalizationChapter.id);
    assert(
      normalized.map((section) => section.id).join(",") ===
        expectedNormalizedIds.join(",") &&
        normalized.every((section, index) => section.sortOrder === index + 1),
      "Repositioning did not normalize duplicate and gapped sort orders.",
    );

    console.log("Section-repositioning integration checks passed.");
  } finally {
    if (lawId) {
      await db
        .delete(sectionReorderAuditEvents)
        .where(eq(sectionReorderAuditEvents.lawId, lawId));
    }
    if (sectionIds.length) {
      await db
        .delete(sectionLinks)
        .where(
          or(
            inArray(sectionLinks.sourceSectionId, sectionIds),
            inArray(sectionLinks.targetSectionId, sectionIds),
          ),
        );
      await db.delete(annotations).where(inArray(annotations.sectionId, sectionIds));
      await db.delete(bookmarks).where(inArray(bookmarks.sectionId, sectionIds));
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
    if (lawId) await db.delete(laws).where(eq(laws.id, lawId));
  }
}

void main()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
