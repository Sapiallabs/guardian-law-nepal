import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { eq, inArray, or } from "drizzle-orm";

import { getDatabase } from "@/db/client";
import {
  amendmentActions,
  amendments,
  annotationComments,
  annotations,
  bookmarks,
  chapters,
  editorNotes,
  laws,
  recentViews,
  sectionLinks,
  sectionReorderAuditEvents,
  sectionRevisions,
  sections,
  users,
} from "@/db/schema";
import { ROLE_KEYS, rolePermissionKeys } from "@/modules/auth/rbac";
import { addAmendmentAction, createAmendment, createSectionLink } from "@/modules/legal/amendments";
import {
  createChapter,
  createLaw,
  createSection,
  ensureEditableDraft,
  getDraft,
  permanentlyDeleteSection,
  publishDraft,
  saveDraft,
} from "@/modules/legal/content";
import { PermanentSectionDeletionError } from "@/modules/legal/content-deletion-policy";
import { createEditorNote } from "@/modules/legal/editor-notes";
import { recordRecentView, toggleBookmark } from "@/modules/legal/workspace";

config({ path: ".env.local", override: false });

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

function documentWith(text: string) {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

async function main() {
  const db = getDatabase();
  const [superAdmin] = await db.select({ id: users.id }).from(users).limit(1);
  assert(superAdmin, "Permanent-deletion verification requires the seeded Super Admin.");

  const marker = randomUUID();
  const superAdminActor = {
    permissions: rolePermissionKeys[ROLE_KEYS.superAdmin],
    roles: [ROLE_KEYS.superAdmin],
  };
  const contentEditorActor = {
    permissions: rolePermissionKeys[ROLE_KEYS.contentEditor],
    roles: [ROLE_KEYS.contentEditor],
  };
  let lawId: string | undefined;
  let chapterId: string | undefined;
  let subjectSectionId: string | undefined;
  let companionSectionId: string | undefined;
  let amendmentId: string | undefined;

  try {
    const law = await createLaw({
      slug: `permanent-section-deletion-${marker}`,
      title: `Permanent section deletion ${marker}`,
      userId: superAdmin.id,
    });
    lawId = law.id;
    const chapter = await createChapter({
      lawId,
      chapterNumber: "1",
      sortOrder: 1,
      title: "Deletion verification",
      userId: superAdmin.id,
    });
    chapterId = chapter.id;
    const subject = await createSection({
      chapterId,
      lawId,
      sectionNumber: "1",
      sortOrder: 1,
      title: "Published deletion subject",
      userId: superAdmin.id,
    });
    subjectSectionId = subject.id;
    const companion = await createSection({
      chapterId,
      lawId,
      sectionNumber: "2",
      sortOrder: 2,
      title: "Dependency companion",
      userId: superAdmin.id,
    });
    companionSectionId = companion.id;

    const initialDraft = await getDraft(subject.id);
    assert(initialDraft, "The verification draft is missing.");
    await saveDraft({
      contentJson: documentWith("Published deletion verification text."),
      lawId,
      sectionId: subject.id,
      userId: superAdmin.id,
    });
    await publishDraft({ sectionId: subject.id, revisionId: initialDraft.id, userId: superAdmin.id });
    const workingDraft = await ensureEditableDraft(subject.id, superAdmin.id);

    const annotationId = randomUUID();
    await db.insert(annotations).values({
      anchor: { end: 8, start: 0 },
      id: annotationId,
      noteContent: "Private annotation content must not enter the audit record.",
      sectionId: subject.id,
      sectionRevisionId: initialDraft.id,
      selectedText: "Published",
      userId: superAdmin.id,
    });
    await db.insert(annotationComments).values({
      annotationId,
      commentContent: "Private annotation comment must not enter the audit record.",
      id: randomUUID(),
      userId: superAdmin.id,
    });
    await toggleBookmark(superAdmin.id, subject.id);
    await recordRecentView(superAdmin.id, subject.id, initialDraft.id);
    await createEditorNote({
      contentJson: documentWith("Editorial dependency."),
      lawId,
      sectionId: subject.id,
      sectionRevisionId: initialDraft.id,
      title: "Deletion dependency",
      userId: superAdmin.id,
    });
    await createSectionLink({
      linkText: "Dependency companion",
      sourceSectionId: companion.id,
      targetSectionId: subject.id,
      userId: superAdmin.id,
    });
    const amendment = await createAmendment({
      lawId,
      particulars: "Draft dependency cleanup.",
      title: "Deletion dependency amendment",
      userId: superAdmin.id,
    });
    amendmentId = amendment.id;
    await addAmendmentAction({
      actionType: "MODIFY",
      amendmentId: amendment.id,
      lawId,
      legalText: "Draft amendment dependency.",
      sectionId: subject.id,
      sortOrder: 0,
      userId: superAdmin.id,
    });

    await permanentlyDeleteSection({
      actor: contentEditorActor,
      deletionReason: "Superseded legal content.",
      lawId,
      publishedDeletionConfirmation: "DELETE",
      sectionId: subject.id,
      userId: superAdmin.id,
    })
      .then(() => {
        throw new Error("Content Editor deleted published section history.");
      })
      .catch((error: unknown) => {
        assert(
          error instanceof PermanentSectionDeletionError &&
            error.code === "section-published-delete-requires-super-admin",
          "Published section deletion did not enforce Super Admin authorization.",
        );
      });
    await permanentlyDeleteSection({
      actor: superAdminActor,
      lawId,
      publishedDeletionConfirmation: "DELETE",
      sectionId: subject.id,
      userId: superAdmin.id,
    })
      .then(() => {
        throw new Error("Published section was deleted without a reason.");
      })
      .catch((error: unknown) => {
        assert(
          error instanceof PermanentSectionDeletionError &&
            error.code === "section-deletion-reason-required",
          "Published section deletion did not require a reason.",
        );
      });
    await permanentlyDeleteSection({
      actor: superAdminActor,
      deletionReason: "Superseded legal content.",
      lawId,
      sectionId: subject.id,
      userId: superAdmin.id,
    })
      .then(() => {
        throw new Error("Published section was deleted without DELETE confirmation.");
      })
      .catch((error: unknown) => {
        assert(
          error instanceof PermanentSectionDeletionError &&
            error.code === "section-published-deletion-confirmation-required",
          "Published section deletion did not require DELETE confirmation.",
        );
      });

    await permanentlyDeleteSection({
      actor: superAdminActor,
      deletionReason: "Superseded legal content.",
      lawId,
      publishedDeletionConfirmation: "DELETE",
      sectionId: subject.id,
      userId: superAdmin.id,
    });

    const [sectionAfterDeletion] = await db
      .select({ id: sections.id })
      .from(sections)
      .where(eq(sections.id, subject.id));
    const [revisionAfterDeletion] = await db
      .select({ id: sectionRevisions.id })
      .from(sectionRevisions)
      .where(eq(sectionRevisions.sectionId, subject.id));
    const [annotationAfterDeletion] = await db
      .select({ id: annotations.id })
      .from(annotations)
      .where(eq(annotations.sectionId, subject.id));
    const [annotationCommentAfterDeletion] = await db
      .select({ id: annotationComments.id })
      .from(annotationComments)
      .where(eq(annotationComments.annotationId, annotationId));
    const [bookmarkAfterDeletion] = await db
      .select({ id: bookmarks.id })
      .from(bookmarks)
      .where(eq(bookmarks.sectionId, subject.id));
    const [recentViewAfterDeletion] = await db
      .select({ id: recentViews.id })
      .from(recentViews)
      .where(eq(recentViews.sectionId, subject.id));
    const [noteAfterDeletion] = await db
      .select({ id: editorNotes.id })
      .from(editorNotes)
      .where(eq(editorNotes.sectionId, subject.id));
    const [linkAfterDeletion] = await db
      .select({ id: sectionLinks.id })
      .from(sectionLinks)
      .where(or(eq(sectionLinks.sourceSectionId, subject.id), eq(sectionLinks.targetSectionId, subject.id)));
    const [amendmentActionAfterDeletion] = await db
      .select({ id: amendmentActions.id })
      .from(amendmentActions)
      .where(eq(amendmentActions.sectionId, subject.id));
    assert(
      !sectionAfterDeletion &&
        !revisionAfterDeletion &&
        !annotationAfterDeletion &&
        !annotationCommentAfterDeletion &&
        !bookmarkAfterDeletion &&
        !recentViewAfterDeletion &&
        !noteAfterDeletion &&
        !linkAfterDeletion &&
        !amendmentActionAfterDeletion,
      "Permanent section deletion left dependent records behind.",
    );

    const [auditEvent] = await db
      .select()
      .from(sectionReorderAuditEvents)
      .where(eq(sectionReorderAuditEvents.sectionId, subject.id));
    const auditMetadata = JSON.stringify(auditEvent?.metadata ?? {});
    assert(
      auditEvent?.action === "SECTION_DELETED" &&
        auditEvent.changedByUserId === superAdmin.id &&
        auditMetadata.includes("Superseded legal content.") &&
        !auditMetadata.includes("Private annotation content") &&
        !auditMetadata.includes("Private annotation comment"),
      "Permanent deletion did not retain a privacy-safe administrative audit event.",
    );
    assert(workingDraft.status === "DRAFT", "The published-plus-draft fixture was not created.");

    console.log("Permanent section-deletion integration checks passed.");
  } finally {
    if (lawId) {
      await db
        .delete(sectionReorderAuditEvents)
        .where(eq(sectionReorderAuditEvents.lawId, lawId));
    }
    if (amendmentId) {
      await db.delete(amendmentActions).where(eq(amendmentActions.amendmentId, amendmentId));
      await db.delete(amendments).where(eq(amendments.id, amendmentId));
    }
    const remainingSectionIds = [subjectSectionId, companionSectionId].filter(
      (id): id is string => Boolean(id),
    );
    if (remainingSectionIds.length) {
      await db
        .delete(annotationComments)
        .where(
          inArray(
            annotationComments.annotationId,
            db
              .select({ id: annotations.id })
              .from(annotations)
              .where(inArray(annotations.sectionId, remainingSectionIds)),
          ),
        );
      await db.delete(annotations).where(inArray(annotations.sectionId, remainingSectionIds));
      await db.delete(bookmarks).where(inArray(bookmarks.sectionId, remainingSectionIds));
      await db.delete(recentViews).where(inArray(recentViews.sectionId, remainingSectionIds));
      await db.delete(editorNotes).where(inArray(editorNotes.sectionId, remainingSectionIds));
      await db
        .delete(sectionLinks)
        .where(
          or(
            inArray(sectionLinks.sourceSectionId, remainingSectionIds),
            inArray(sectionLinks.targetSectionId, remainingSectionIds),
          ),
        );
      await db
        .update(sections)
        .set({ currentPublishedRevisionId: null })
        .where(inArray(sections.id, remainingSectionIds));
      await db
        .delete(sectionRevisions)
        .where(inArray(sectionRevisions.sectionId, remainingSectionIds));
      await db.delete(sections).where(inArray(sections.id, remainingSectionIds));
    }
    if (chapterId) await db.delete(chapters).where(eq(chapters.id, chapterId));
    if (lawId) await db.delete(laws).where(eq(laws.id, lawId));
  }
}

void main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exitCode = 1;
  },
);
