import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { eq, inArray, sql } from "drizzle-orm";

import { getDatabase } from "@/db/client";
import {
  amendmentActions,
  amendments,
  annotationComments,
  annotations,
  bookmarks,
  chapters,
  legalFamilies,
  laws,
  roles,
  sectionReorderAuditEvents,
  sectionLinks,
  sectionRevisions,
  sections,
  users,
  userRoles,
} from "@/db/schema";
import { addAmendmentAction, createAmendment, createSectionLink, listPublishedAmendments, publishAmendment } from "@/modules/legal/amendments";
import { ROLE_KEYS, rolePermissionKeys } from "@/modules/auth/rbac";
import { bulkPublishDrafts, createChapter, createLaw, createSection, deleteDraftSection, deleteEmptyChapter, deleteLawInstrument, ensureEditableDraft, getCurrentPublishedRevision, getDraft, publishDraft, saveDraft, updateChapter, updateSection } from "@/modules/legal/content";
import { LegalContentDeletionError } from "@/modules/legal/content-deletion-policy";
import { InstrumentDeletionError } from "@/modules/legal/instrument-deletion-policy";
import { createLegalFamily } from "@/modules/legal/families";
import { getPublishedLaws, listPublishedFamilyInstruments } from "@/modules/legal/reader";
import {
  listSearchablePublishedLaws,
  searchPublishedLaw,
} from "@/modules/legal/search";
import { createAnnotation, getUserAnnotationsForRevision, getUserBookmarks, toggleBookmark } from "@/modules/legal/workspace";

config({ path: ".env.local", override: false });

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

const documentWith = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

async function main() {
  const db = getDatabase();
  const [superAdmin] = await db.select({ id: users.id }).from(users).limit(1);
  assert(superAdmin, "Workflow verification requires the seeded Super Admin.");

  const marker = randomUUID();
  const slug = `mariadb-workflow-${marker}`;
  const draftFamilyLawSlug = `mariadb-draft-sibling-${marker}`;
  let lawId: string | undefined;
  let chapterId: string | undefined;
  let privateUserId: string | undefined;
  let loginUserId: string | undefined;
  let deletionPolicyDraftLawId: string | undefined;
  let deletionPolicyGeneralDraftLawId: string | undefined;
  let deletionPolicyPublishedLawId: string | undefined;
  let deletionPolicyPublishedSectionId: string | undefined;
  let legalFamilyId: string | undefined;
  let draftFamilyLawId: string | undefined;
  let secondaryLegalFamilyId: string | undefined;
  let secondaryLawId: string | undefined;
  let secondaryChapterId: string | undefined;
  let secondarySectionId: string | undefined;
  const sectionIds: string[] = [];
  const amendmentIds: string[] = [];

  try {
    const { provisioningAuth } = await import("@/modules/auth/auth");
    const loginEmail = `mariadb-super-${marker}@example.test`;
    const loginPassword = `${randomUUID()}Aa1!`;
    await provisioningAuth.api.signUpEmail({ body: { name: "MariaDB login verifier", email: loginEmail, password: loginPassword } });
    const [loginUser] = await db.select().from(users).where(eq(users.email, loginEmail));
    const [superAdminRole] = await db.select().from(roles).where(eq(roles.key, "super-admin"));
    assert(loginUser && superAdminRole, "Could not provision the Super Admin login verifier.");
    loginUserId = loginUser.id;
    await db.insert(userRoles).values({ userId: loginUser.id, roleId: superAdminRole.id });
    const login = await provisioningAuth.api.signInEmail({ body: { email: loginEmail, password: loginPassword } });
    assert(login.user?.id === loginUser.id, "Super Admin email/password login failed.");

    privateUserId = randomUUID();
    await db.insert(users).values({
      id: privateUserId,
      name: "MariaDB privacy verifier",
      email: `mariadb-privacy-${marker}@example.test`,
    });

    const legalFamily = await createLegalFamily({
      title: `MariaDB family ${marker}`,
      slug: `mariadb-family-${marker}`,
      description: "Legal family coverage for published-library queries.",
      userId: superAdmin.id,
    });
    legalFamilyId = legalFamily.id;

    const law = await createLaw({
      title: `MariaDB Act ${marker}`,
      shortTitle: `MDB ${marker}`,
      slug,
      legalFamilyId: legalFamily.id,
      instrumentYear: "2080",
      userId: superAdmin.id,
    });
    lawId = law.id;
    draftFamilyLawId = (await createLaw({
      title: `MariaDB draft sibling ${marker}`,
      slug: draftFamilyLawSlug,
      legalFamilyId: legalFamily.id,
      userId: superAdmin.id,
    })).id;
    const chapter = await createChapter({ lawId, chapterNumber: "1", title: "प्रमाणिकरण अध्याय", sortOrder: 1, userId: superAdmin.id });
    chapterId = chapter.id;

    const section22 = await createSection({ lawId, chapterId, sectionNumber: "22", title: "Initial compliance", sortOrder: 1, userId: superAdmin.id });
    const section23 = await createSection({ lawId, chapterId, sectionNumber: "23", title: "Related procedure", sortOrder: 2, userId: superAdmin.id });
    sectionIds.push(section22.id, section23.id);
    const permanent22 = section22.id;
    const permanent23 = section23.id;

    await updateChapter({ id: chapter.id, lawId, chapterNumber: "IA", title: "प्रमाणिकरण परिमार्जित अध्याय", sortOrder: 1, userId: superAdmin.id });
    await updateChapter({ id: chapter.id, lawId, chapterNumber: "1", title: "प्रमाणिकरण अध्याय", sortOrder: 1, userId: superAdmin.id });
    const [updatedChapter] = await db.select().from(chapters).where(eq(chapters.id, chapter.id));
    const attachedSections = await db.select({ id: sections.id }).from(sections).where(eq(sections.chapterId, chapter.id));
    assert(updatedChapter?.id === chapter.id && updatedChapter.chapterNumber === "1" && updatedChapter.title === "प्रमाणिकरण अध्याय", "Chapter metadata update did not preserve the existing chapter ID.");
    assert(attachedSections.length === 2 && attachedSections.every((section) => section.id === section22.id || section.id === section23.id), "Chapter metadata update detached existing sections.");
    const chapterAuditEvents = await db
      .select()
      .from(sectionReorderAuditEvents)
      .where(eq(sectionReorderAuditEvents.chapterId, chapter.id));
    const chapterUpdateEvents = chapterAuditEvents.filter(
      (event) => event.action === "CHAPTER_UPDATED",
    );
    assert(chapterUpdateEvents.length === 2, "Chapter updates were not retained in the legal-content audit trail.");
    assert(
      chapterUpdateEvents.every((event) =>
        event.lawId === lawId &&
        event.chapterId === chapter.id &&
        event.changedByUserId === superAdmin.id &&
        event.sectionId === null &&
        event.sectionNumber === null &&
        event.oldSortOrder === null &&
        event.newSortOrder === null &&
        event.placement === null &&
        event.targetSectionId === null &&
        event.targetSectionNumber === null,
      ),
      "Chapter audit events did not persist nullable reorder fields with their law, chapter, and actor metadata.",
    );
    await deleteEmptyChapter({ lawId, chapterId: chapter.id, userId: superAdmin.id })
      .then(() => { throw new Error("A chapter containing sections was deleted."); })
      .catch((error: unknown) => {
        assert(error instanceof LegalContentDeletionError && error.code === "chapter-has-sections", "A chapter with sections was not protected from deletion.");
      });
    const emptyChapter = await createChapter({ lawId, chapterNumber: "EMPTY", title: "Empty deletion verifier", sortOrder: 9, userId: superAdmin.id });
    await deleteEmptyChapter({ lawId, chapterId: emptyChapter.id, userId: superAdmin.id });
    assert(!(await db.select({ id: chapters.id }).from(chapters).where(eq(chapters.id, emptyChapter.id))).length, "An eligible empty chapter was not deleted.");
    const [emptyChapterDeletionAudit] = await db
      .select()
      .from(sectionReorderAuditEvents)
      .where(eq(sectionReorderAuditEvents.chapterId, emptyChapter.id));
    assert(
      emptyChapterDeletionAudit?.action === "CHAPTER_DELETED" &&
        emptyChapterDeletionAudit.lawId === lawId &&
        emptyChapterDeletionAudit.changedByUserId === superAdmin.id &&
        emptyChapterDeletionAudit.sectionId === null &&
        emptyChapterDeletionAudit.placement === null,
      "Deleting an eligible empty chapter did not retain its audit event.",
    );
    const deletableDraft = await createSection({ lawId, chapterId, sectionNumber: "24", title: "Disposable draft", sortOrder: 3, userId: superAdmin.id });
    await deleteDraftSection({ lawId, sectionId: deletableDraft.id, userId: superAdmin.id });
    assert(!(await db.select({ id: sections.id }).from(sections).where(eq(sections.id, deletableDraft.id))).length, "An unused draft section was not deleted.");
    const [draftDeletionAudit] = await db
      .select()
      .from(sectionReorderAuditEvents)
      .where(eq(sectionReorderAuditEvents.sectionId, deletableDraft.id));
    assert(
      draftDeletionAudit?.action === "SECTION_DELETED" &&
        draftDeletionAudit.lawId === lawId &&
        draftDeletionAudit.chapterId === chapterId &&
        draftDeletionAudit.sectionNumber === "24" &&
        draftDeletionAudit.changedByUserId === superAdmin.id &&
        draftDeletionAudit.newSortOrder === null &&
        draftDeletionAudit.placement === null,
      "Deleting an eligible draft section did not retain its audit event.",
    );
    const linkedDraft = await createSection({ lawId, chapterId, sectionNumber: "25", title: "Linked draft", sortOrder: 3, userId: superAdmin.id });
    const draftLink = await createSectionLink({ sourceSectionId: linkedDraft.id, targetSectionId: section22.id, linkText: "Deletion dependency verifier", userId: superAdmin.id });
    await deleteDraftSection({ lawId, sectionId: linkedDraft.id, userId: superAdmin.id })
      .then(() => { throw new Error("A linked draft section was deleted."); })
      .catch((error: unknown) => {
        assert(error instanceof LegalContentDeletionError && error.code === "section-has-related-provision-links", "A linked draft section was not protected from deletion.");
      });
    await db.delete(sectionLinks).where(eq(sectionLinks.id, draftLink.id));
    await deleteDraftSection({ lawId, sectionId: linkedDraft.id, userId: superAdmin.id });
    await updateSection({ id: section22.id, lawId, sectionNumber: "22A", title: "Renumbering metadata check", changedByUserId: superAdmin.id });
    const [renumberedMetadata] = await db.select().from(sections).where(eq(sections.id, section22.id));
    assert(renumberedMetadata?.id === permanent22 && renumberedMetadata.sectionNumber === "22A", "Metadata renumbering changed the permanent Section UUID.");
    await updateSection({ id: section22.id, lawId, sectionNumber: "22", title: "Initial compliance", changedByUserId: superAdmin.id });

    const initialDraft = await getDraft(section22.id);
    assert(initialDraft, "Section 22 initial draft is missing.");
    const nepaliText = "नेपाल कानुनको प्रमाणिकरण पाठ र देवनागरी परीक्षण।";
    const initialDocument = {
      type: "doc",
      content: [
        { type: "paragraph", content: [{ type: "text", text: nepaliText }] },
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Particulars" }] }] },
                { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Amount" }] }] },
              ],
            },
            {
              type: "tableRow",
              content: [
                { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "Capital" }] }] },
                { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "10,000" }] }] },
              ],
            },
          ],
        },
      ],
    };
    await saveDraft({ lawId, sectionId: section22.id, contentJson: initialDocument, userId: superAdmin.id });
    await publishDraft({ sectionId: section22.id, revisionId: initialDraft.id, userId: superAdmin.id });
    const revision1 = await getCurrentPublishedRevision(section22.id);
    assert(revision1?.id === initialDraft.id && revision1.contentText.includes("देवनागरी"), "Revision 1 was not published with Unicode text.");
    assert(revision1?.contentText.includes("Capital") && JSON.stringify(revision1.contentJson).includes('"table"'), "Table JSON or table-cell text was not persisted with the revision.");
    assert(JSON.stringify(revision1.contentJson) === JSON.stringify(initialDocument), "Tiptap JSON did not round-trip through MariaDB.");
    assert((await searchPublishedLaw("Capital")).some((result) => result.sectionId === section22.id), "Table-cell text was not searchable.");
    await deleteDraftSection({ lawId, sectionId: section22.id, userId: superAdmin.id })
      .then(() => { throw new Error("A published section was deleted."); })
      .catch((error: unknown) => {
        assert(error instanceof LegalContentDeletionError && error.code === "section-has-published-revision-history", "A published section was not protected from deletion.");
      });

    const section23Draft = await getDraft(section23.id);
    assert(section23Draft, "Section 23 draft is missing.");
    await saveDraft({ lawId, sectionId: section23.id, contentJson: documentWith("Published procedure text."), userId: superAdmin.id });
    await publishDraft({ sectionId: section23.id, revisionId: section23Draft.id, userId: superAdmin.id });

    assert(
      (await getPublishedLaws()).some((publishedLaw) => publishedLaw.id === law.id && publishedLaw.legalFamilyId === legalFamily.id),
      "Published library query did not return the family-linked instrument.",
    );
    const publishedFamilyInstruments = await listPublishedFamilyInstruments(legalFamily.id);
    assert(
      publishedFamilyInstruments.some((instrument) => instrument.id === law.id),
      "Published family query did not return the published instrument.",
    );
    assert(
      !publishedFamilyInstruments.some((instrument) => instrument.id === draftFamilyLawId),
      "Draft-only family sibling appeared in the published family query.",
    );

    await createAnnotation({ userId: privateUserId, sectionId: section22.id, revisionId: revision1.id, selectedText: "प्रमाणिकरण", anchor: { start: 10, end: 22 }, noteContent: "Private historical annotation" });
    assert((await getUserAnnotationsForRevision(privateUserId, revision1.id)).length === 1, "Owner cannot retrieve private annotation.");
    assert((await getUserAnnotationsForRevision(superAdmin.id, revision1.id)).length === 0, "Super Admin received another user's private annotation.");

    const revision2Draft = await ensureEditableDraft(section22.id, superAdmin.id);
    await saveDraft({ lawId, sectionId: section22.id, contentJson: documentWith("Revision 2 current legal text."), userId: superAdmin.id });
    await publishDraft({ sectionId: section22.id, revisionId: revision2Draft.id, userId: superAdmin.id, revisionReason: "LEGAL_CHANGE" });
    const revision2 = await getCurrentPublishedRevision(section22.id);
    assert(revision2?.id === revision2Draft.id, "Revision 2 did not become current.");
    const [historicalRevision] = await db.select().from(sectionRevisions).where(eq(sectionRevisions.id, revision1.id));
    assert(historicalRevision?.status === "PUBLISHED" && historicalRevision.contentText.includes("देवनागरी"), "Revision 1 is not retained as history.");
    assert((await getUserAnnotationsForRevision(privateUserId, revision1.id)).length === 1, "Historical annotation no longer targets Revision 1.");

    const amendment1 = await createAmendment({ lawId, title: "2081 Amendment", amendmentYear: "2081", particulars: "Modify Section 22 and add Section 22A.", effectiveDate: new Date("2026-01-01"), userId: superAdmin.id });
    amendmentIds.push(amendment1.id);
    await addAmendmentAction({ lawId, amendmentId: amendment1.id, actionType: "MODIFY", sectionId: section22.id, legalText: "Modified Section 22 legal text.", sortOrder: 0, userId: superAdmin.id });
    await addAmendmentAction({ lawId, amendmentId: amendment1.id, actionType: "ADD", chapterId, insertAfterSectionId: section22.id, newSectionNumber: "22A", newSectionTitle: "Inserted Section 22A", legalText: "Section 22A legal text.", sortOrder: 1, userId: superAdmin.id });
    await publishAmendment({ lawId, amendmentId: amendment1.id, userId: superAdmin.id });
    const orderedAfterAdd = await db.select().from(sections).where(eq(sections.lawId, lawId)).orderBy(sections.sortOrder);
    assert(orderedAfterAdd.map((section) => section.sectionNumber).join(",") === "22,22A,23", "Section ordering is not 22 → 22A → 23.");
    const section22A = orderedAfterAdd[1];
    sectionIds.push(section22A.id);
    assert(orderedAfterAdd[0].id === permanent22 && orderedAfterAdd[2].id === permanent23, "Existing section UUIDs changed after inserting 22A.");

    const amendment2 = await createAmendment({ lawId, title: "2082 Replacement", amendmentYear: "2082", particulars: "Replace Section 22A.", effectiveDate: new Date("2027-01-01"), userId: superAdmin.id });
    amendmentIds.push(amendment2.id);
    await addAmendmentAction({ lawId, amendmentId: amendment2.id, actionType: "REPLACE", sectionId: section22A.id, legalText: "Replacement Section 22A legal text.", sortOrder: 0, userId: superAdmin.id });
    await publishAmendment({ lawId, amendmentId: amendment2.id, userId: superAdmin.id });

    const amendment3 = await createAmendment({ lawId, title: "2083 Renumbering", amendmentYear: "2083", particulars: "Renumber Section 23.", effectiveDate: new Date("2028-01-01"), userId: superAdmin.id });
    amendmentIds.push(amendment3.id);
    await addAmendmentAction({ lawId, amendmentId: amendment3.id, actionType: "RENUMBER", sectionId: section23.id, newSectionNumber: "23A", sortOrder: 0, userId: superAdmin.id });
    await publishAmendment({ lawId, amendmentId: amendment3.id, userId: superAdmin.id });
    const [renumbered] = await db.select().from(sections).where(eq(sections.id, section23.id));
    assert(renumbered?.id === permanent23 && renumbered.sectionNumber === "23A", "RENUMBER did not preserve Section 23 identity.");

    const amendment4 = await createAmendment({ lawId, title: "2084 Repeal", amendmentYear: "2084", particulars: "Repeal Section 22A.", effectiveDate: new Date("2029-01-01"), userId: superAdmin.id });
    amendmentIds.push(amendment4.id);
    await addAmendmentAction({ lawId, amendmentId: amendment4.id, actionType: "REPEAL", sectionId: section22A.id, sortOrder: 0, userId: superAdmin.id });
    await publishAmendment({ lawId, amendmentId: amendment4.id, userId: superAdmin.id });
    const [repealed] = await db.select().from(sections).where(eq(sections.id, section22A.id));
    assert(repealed?.status === "REPEALED", "REPEAL did not retain the section as repealed.");
    const amendmentHistory = await listPublishedAmendments(lawId);
    assert(amendmentHistory.length === 4 && amendmentHistory.map((amendment) => amendment.serial).join(",") === "1,2,3,4", "Multiple-year amendment history/order is incorrect.");

    await toggleBookmark(privateUserId, section22.id);
    assert((await getUserBookmarks(privateUserId)).some((bookmark) => bookmark.sectionId === section22.id), "Bookmark was not retained.");
    await createSectionLink({ sourceSectionId: section22.id, targetSectionId: section23.id, linkText: "See Section 23A", userId: superAdmin.id });

    const secondaryFamily = await createLegalFamily({
      title: `MariaDB search family ${marker}`,
      slug: `mariadb-search-family-${marker}`,
      description: "Independent legal family for public-search filters.",
      userId: superAdmin.id,
    });
    secondaryLegalFamilyId = secondaryFamily.id;
    const secondaryLaw = await createLaw({
      title: `MariaDB search companion ${marker}`,
      slug: `mariadb-search-companion-${marker}`,
      legalFamilyId: secondaryFamily.id,
      userId: superAdmin.id,
    });
    secondaryLawId = secondaryLaw.id;
    const secondaryChapter = await createChapter({
      lawId: secondaryLaw.id,
      chapterNumber: "1",
      title: "Search filter verifier",
      sortOrder: 1,
      userId: superAdmin.id,
    });
    secondaryChapterId = secondaryChapter.id;
    const secondarySection = await createSection({
      lawId: secondaryLaw.id,
      chapterId: secondaryChapter.id,
      sectionNumber: "1",
      title: "Late text search verifier",
      sortOrder: 1,
      userId: superAdmin.id,
    });
    secondarySectionId = secondarySection.id;
    const secondaryDraft = await getDraft(secondarySection.id);
    assert(secondaryDraft, "Secondary search verifier draft is missing.");
    const sharedSearchPhrase = "Modified Section 22 legal text";
    const secondarySearchText = [
      "Opening recital for the independent search verifier.",
      "Background procedural material explains filings and notices. ".repeat(10),
      `The decisive companion clause confirms ${sharedSearchPhrase}.`,
      "A company may, subject to prescribed conditions, submit a registration statement.",
      "Closing recital for the independent search verifier.",
    ].join(" ");
    await saveDraft({
      lawId: secondaryLaw.id,
      sectionId: secondarySection.id,
      contentJson: documentWith(secondarySearchText),
      userId: superAdmin.id,
    });
    await publishDraft({
      sectionId: secondarySection.id,
      revisionId: secondaryDraft.id,
      userId: superAdmin.id,
    });

    const actTitleResult = (await searchPublishedLaw(law.title)).find(
      (result) => result.lawSlug === slug,
    );
    assert(actTitleResult, "Act-title search failed.");
    assert(
      actTitleResult.snippet === "",
      "A metadata-only search result rendered unrelated opening legal text.",
    );
    assert((await searchPublishedLaw("Initial compliance")).some((result) => result.sectionId === section22.id), "Section-title search failed.");
    assert((await searchPublishedLaw("Modified Section 22 legal text")).some((result) => result.sectionId === section22.id), "Legal-text search failed.");
    assert((await searchPublishedLaw("22A")).some((result) => result.sectionId === section22A.id), "Exact short section-number search failed.");
    assert(
      !(await searchPublishedLaw(`MariaDB draft sibling ${marker}`)).some(
        (result) => result.lawSlug === draftFamilyLawSlug,
      ),
      "Draft-only instrument appeared in direct public search results.",
    );
    const sharedSearchResults = await searchPublishedLaw(sharedSearchPhrase);
    const lateMatch = sharedSearchResults.find(
      (result) => result.sectionId === secondarySection.id,
    );
    assert(lateMatch, "Normal multiword search did not return the late matching content.");
    assert(
      lateMatch.snippet.includes(sharedSearchPhrase) && lateMatch.snippet.startsWith("…"),
      "Search snippet was not centered around the late matching content.",
    );
    const separatedKeywordMatch = (await searchPublishedLaw("company registration")).find(
      (result) => result.sectionId === secondarySection.id,
    );
    assert(
      separatedKeywordMatch &&
        separatedKeywordMatch.snippet.includes("company") &&
        separatedKeywordMatch.snippet.includes("registration"),
      "Normal multiword search did not match separated words in legal text.",
    );
    assert(
      (await searchPublishedLaw(`"${sharedSearchPhrase}"`, {
        instrumentSlug: secondaryLaw.slug,
      })).some((result) => result.sectionId === secondarySection.id),
      "Quoted exact phrase search did not return its continuous phrase.",
    );
    assert(
      !(await searchPublishedLaw('"company registration"', {
        instrumentSlug: secondaryLaw.slug,
      })).some((result) => result.sectionId === secondarySection.id),
      "Quoted exact phrase search matched separated words.",
    );
    const primaryFamilySearchResults = await searchPublishedLaw(sharedSearchPhrase, {
      familySlug: legalFamily.slug,
    });
    assert(
      primaryFamilySearchResults.some((result) => result.sectionId === section22.id) &&
        primaryFamilySearchResults.every((result) => result.lawSlug === slug),
      "Primary legal-family filter returned an instrument outside its family.",
    );
    const secondaryFamilySearchResults = await searchPublishedLaw(sharedSearchPhrase, {
      familySlug: secondaryFamily.slug,
    });
    assert(
      secondaryFamilySearchResults.some(
        (result) => result.sectionId === secondarySection.id,
      ) && secondaryFamilySearchResults.every((result) => result.lawSlug === secondaryLaw.slug),
      "Secondary legal-family filter returned an instrument outside its family.",
    );
    const instrumentSearchResults = await searchPublishedLaw(sharedSearchPhrase, {
      instrumentSlug: secondaryLaw.slug,
    });
    assert(
      instrumentSearchResults.some((result) => result.sectionId === secondarySection.id) &&
        instrumentSearchResults.every((result) => result.lawSlug === secondaryLaw.slug),
      "Instrument filter returned a different instrument.",
    );
    assert(
      (await searchPublishedLaw(sharedSearchPhrase, {
        familySlug: legalFamily.slug,
        instrumentSlug: secondaryLaw.slug,
      })).length === 0,
      "Mismatched legal-family and instrument filters returned public results.",
    );
    const searchableOptions = await listSearchablePublishedLaws();
    assert(
      searchableOptions.some(
        (option) => option.slug === slug && option.familySlug === legalFamily.slug,
      ) && searchableOptions.some(
        (option) =>
          option.slug === secondaryLaw.slug &&
          option.familySlug === secondaryFamily.slug,
      ),
      "Published instruments were absent from public search options.",
    );
    assert(
      !searchableOptions.some((option) => option.slug === draftFamilyLawSlug),
      "Draft-only family sibling appeared in public search options.",
    );
    const bulkDraft22 = await ensureEditableDraft(section22.id, superAdmin.id);
    const bulkDraft23 = await ensureEditableDraft(section23.id, superAdmin.id);
    await saveDraft({ lawId, sectionId: section22.id, contentJson: documentWith("Bulk publication legal text for Section 22."), userId: superAdmin.id });
    await saveDraft({ lawId, sectionId: section23.id, contentJson: documentWith("Bulk publication legal text for Section 23."), userId: superAdmin.id });
    const bulkResult = await bulkPublishDrafts({ lawId, sectionIds: [section22.id, section23.id], userId: superAdmin.id });
    assert(bulkResult.published === 2 && bulkResult.skipped === 0, "Bulk publication did not publish both eligible drafts.");
    assert((await getCurrentPublishedRevision(section22.id))?.id === bulkDraft22.id && (await getCurrentPublishedRevision(section23.id))?.id === bulkDraft23.id, "Bulk publication did not update current revision pointers.");
    assert((await searchPublishedLaw("Bulk publication", lawId)).every((result) => result.lawSlug === slug), "Act-scoped search returned another Act.");
    const unpublished = await ensureEditableDraft(section23.id, superAdmin.id);
    const draftOnlyToken = `unpublished-secret-${randomUUID()}`;
    await saveDraft({ lawId, sectionId: section23.id, contentJson: documentWith(draftOnlyToken), userId: superAdmin.id });
    assert(!(await searchPublishedLaw(draftOnlyToken)).some((result) => result.sectionId === section23.id), "Unpublished draft appeared in public search.");
    assert(unpublished.status === "DRAFT", "Expected a draft for search isolation check.");

    const currentBeforeFailure = await getCurrentPublishedRevision(section22.id);
    const [revisionCountBeforeFailure] = await db.select({ count: sql<number>`count(*)` }).from(sectionRevisions).where(eq(sectionRevisions.sectionId, section22.id));
    const rollbackChapter = await createChapter({ lawId, chapterNumber: "2", title: "Rollback verifier", sortOrder: 2, userId: superAdmin.id });
    const badAmendment = await createAmendment({ lawId, title: "Rollback check", amendmentYear: "2085", particulars: "Must roll back.", effectiveDate: new Date("2030-01-01"), userId: superAdmin.id });
    amendmentIds.push(badAmendment.id);
    await addAmendmentAction({ lawId, amendmentId: badAmendment.id, actionType: "MODIFY", sectionId: section22.id, legalText: "This revision must roll back.", sortOrder: 0, userId: superAdmin.id });
    await addAmendmentAction({ lawId, amendmentId: badAmendment.id, actionType: "ADD", chapterId: rollbackChapter.id, insertAfterSectionId: section23.id, newSectionNumber: "24", newSectionTitle: "Invalid anchor", legalText: "Must not persist.", sortOrder: 1, userId: superAdmin.id });
    await publishAmendment({ lawId, amendmentId: badAmendment.id, userId: superAdmin.id }).then(() => { throw new Error("Invalid amendment unexpectedly published."); }).catch((error: unknown) => { if (error instanceof Error && error.message === "Invalid amendment unexpectedly published.") throw error; });
    const currentAfterFailure = await getCurrentPublishedRevision(section22.id);
    const [revisionCountAfterFailure] = await db.select({ count: sql<number>`count(*)` }).from(sectionRevisions).where(eq(sectionRevisions.sectionId, section22.id));
    const [failedAmendment] = await db.select().from(amendments).where(eq(amendments.id, badAmendment.id));
    assert(currentAfterFailure?.id === currentBeforeFailure?.id && revisionCountAfterFailure.count === revisionCountBeforeFailure.count && failedAmendment?.status === "DRAFT", "Failed publication left partial MariaDB state.");

    const superAdminActor = {
      roles: [ROLE_KEYS.superAdmin],
      permissions: rolePermissionKeys[ROLE_KEYS.superAdmin],
    };
    const contentEditorActor = {
      roles: [ROLE_KEYS.contentEditor],
      permissions: rolePermissionKeys[ROLE_KEYS.contentEditor],
    };
    const generalUserActor = {
      roles: [ROLE_KEYS.generalUser],
      permissions: rolePermissionKeys[ROLE_KEYS.generalUser],
    };

    // A published instrument with user-owned research must remain completely
    // intact when a Super Admin confirms deletion but dependency safety fails.
    await deleteLawInstrument({ lawId, actor: superAdminActor, publishedDeletionConfirmation: "DELETE" })
      .then(() => { throw new Error("Published instrument with private research was deleted."); })
      .catch((error: unknown) => {
        assert(
          error instanceof InstrumentDeletionError && error.code === "has-private-research-records",
          "Published deletion did not block private research records.",
        );
      });
    const [protectedLaw] = await db.select({ id: laws.id }).from(laws).where(eq(laws.id, lawId));
    const [protectedAnnotation] = await db.select({ id: annotations.id }).from(annotations).where(eq(annotations.sectionId, section22.id));
    const [protectedBookmark] = await db.select({ id: bookmarks.id }).from(bookmarks).where(eq(bookmarks.sectionId, section22.id));
    assert(protectedLaw && protectedAnnotation && protectedBookmark, "Failed published deletion partially removed dependent data.");

    deletionPolicyDraftLawId = (await createLaw({
      title: `Content Editor deletion draft ${marker}`,
      slug: `content-editor-deletion-draft-${marker}`,
      userId: superAdmin.id,
    })).id;
    await deleteLawInstrument({ lawId: deletionPolicyDraftLawId, actor: contentEditorActor });
    assert(!(await db.select({ id: laws.id }).from(laws).where(eq(laws.id, deletionPolicyDraftLawId))).length, "Content Editor could not delete a draft instrument.");
    deletionPolicyDraftLawId = undefined;

    deletionPolicyGeneralDraftLawId = (await createLaw({
      title: `General User deletion draft ${marker}`,
      slug: `general-user-deletion-draft-${marker}`,
      userId: superAdmin.id,
    })).id;
    await deleteLawInstrument({ lawId: deletionPolicyGeneralDraftLawId, actor: generalUserActor })
      .then(() => { throw new Error("General User deleted a draft instrument."); })
      .catch((error: unknown) => {
        assert(
          error instanceof InstrumentDeletionError && error.code === "not-authorized",
          "General User draft deletion was not rejected by the server-side service.",
        );
      });
    await deleteLawInstrument({ lawId: deletionPolicyGeneralDraftLawId, actor: superAdminActor });
    deletionPolicyGeneralDraftLawId = undefined;

    deletionPolicyPublishedLawId = (await createLaw({
      title: `Published deletion verifier ${marker}`,
      slug: `published-deletion-verifier-${marker}`,
      userId: superAdmin.id,
    })).id;
    const deletionChapter = await createChapter({ lawId: deletionPolicyPublishedLawId, chapterNumber: "1", title: "Deletion verifier", sortOrder: 1, userId: superAdmin.id });
    const deletionSection = await createSection({ lawId: deletionPolicyPublishedLawId, chapterId: deletionChapter.id, sectionNumber: "1", title: "Published verifier section", sortOrder: 1, userId: superAdmin.id });
    deletionPolicyPublishedSectionId = deletionSection.id;
    const deletionDraft = await getDraft(deletionSection.id);
    assert(deletionDraft, "Published deletion verifier draft is missing.");
    await saveDraft({ lawId: deletionPolicyPublishedLawId, sectionId: deletionSection.id, contentJson: documentWith("Published deletion verification text."), userId: superAdmin.id });
    await publishDraft({ sectionId: deletionSection.id, revisionId: deletionDraft.id, userId: superAdmin.id });

    await deleteLawInstrument({ lawId: deletionPolicyPublishedLawId, actor: contentEditorActor, publishedDeletionConfirmation: "DELETE" })
      .then(() => { throw new Error("Content Editor deleted a published instrument."); })
      .catch((error: unknown) => {
        assert(
          error instanceof InstrumentDeletionError && error.code === "published-delete-requires-super-admin",
          "Content Editor published deletion was not rejected by the server-side service.",
        );
      });
    await deleteLawInstrument({ lawId: deletionPolicyPublishedLawId, actor: generalUserActor, publishedDeletionConfirmation: "DELETE" })
      .then(() => { throw new Error("General User deleted a published instrument."); })
      .catch((error: unknown) => {
        assert(
          error instanceof InstrumentDeletionError && error.code === "not-authorized",
          "General User published deletion was not rejected by the server-side service.",
        );
      });
    await deleteLawInstrument({ lawId: deletionPolicyPublishedLawId, actor: superAdminActor })
      .then(() => { throw new Error("Published instrument was deleted without confirmation."); })
      .catch((error: unknown) => {
        assert(
          error instanceof InstrumentDeletionError && error.code === "published-confirmation-required",
          "Published deletion did not require explicit confirmation.",
        );
      });
    const [publishedDeletionStillPresent] = await db.select({ id: laws.id }).from(laws).where(eq(laws.id, deletionPolicyPublishedLawId));
    const [publishedRevisionStillPresent] = await db.select({ id: sectionRevisions.id }).from(sectionRevisions).where(eq(sectionRevisions.sectionId, deletionSection.id));
    assert(publishedDeletionStillPresent && publishedRevisionStillPresent, "Rejected published deletion partially removed legal history.");

    await deleteLawInstrument({ lawId: deletionPolicyPublishedLawId, actor: superAdminActor, publishedDeletionConfirmation: "DELETE" });
    assert(!(await db.select({ id: laws.id }).from(laws).where(eq(laws.id, deletionPolicyPublishedLawId))).length, "Super Admin could not delete a dependency-safe published instrument.");
    assert(!(await db.select({ id: sections.id }).from(sections).where(eq(sections.id, deletionSection.id))).length, "Published instrument deletion left a section behind.");
    assert(!(await db.select({ id: sectionRevisions.id }).from(sectionRevisions).where(eq(sectionRevisions.sectionId, deletionSection.id))).length, "Published instrument deletion left revision history behind.");
    deletionPolicyPublishedLawId = undefined;
    deletionPolicyPublishedSectionId = undefined;

    console.log("MariaDB workflow verification passed.");
  } finally {
    if (deletionPolicyPublishedSectionId) {
      await db.update(sections).set({ currentPublishedRevisionId: null }).where(eq(sections.id, deletionPolicyPublishedSectionId));
      await db.delete(sectionRevisions).where(eq(sectionRevisions.sectionId, deletionPolicyPublishedSectionId));
      await db.delete(sections).where(eq(sections.id, deletionPolicyPublishedSectionId));
    }
    if (deletionPolicyPublishedLawId) {
      await db.delete(chapters).where(eq(chapters.lawId, deletionPolicyPublishedLawId));
      await db.delete(laws).where(eq(laws.id, deletionPolicyPublishedLawId));
    }
    if (deletionPolicyDraftLawId) await db.delete(laws).where(eq(laws.id, deletionPolicyDraftLawId));
    if (deletionPolicyGeneralDraftLawId) await db.delete(laws).where(eq(laws.id, deletionPolicyGeneralDraftLawId));
    if (secondarySectionId) {
      await db.update(sections).set({ currentPublishedRevisionId: null }).where(eq(sections.id, secondarySectionId));
      await db.delete(sectionRevisions).where(eq(sectionRevisions.sectionId, secondarySectionId));
      await db.delete(sections).where(eq(sections.id, secondarySectionId));
    }
    if (secondaryChapterId) await db.delete(chapters).where(eq(chapters.id, secondaryChapterId));
    if (secondaryLawId) await db.delete(laws).where(eq(laws.id, secondaryLawId));
    if (secondaryLegalFamilyId) await db.delete(legalFamilies).where(eq(legalFamilies.id, secondaryLegalFamilyId));
    if (amendmentIds.length) await db.delete(amendmentActions).where(inArray(amendmentActions.amendmentId, amendmentIds));
    if (sectionIds.length) {
      await db.delete(annotationComments).where(inArray(annotationComments.annotationId, db.select({ id: annotations.id }).from(annotations).where(inArray(annotations.sectionId, sectionIds))));
      await db.delete(annotations).where(inArray(annotations.sectionId, sectionIds));
      await db.delete(bookmarks).where(inArray(bookmarks.sectionId, sectionIds));
      await db.delete(sectionLinks).where(inArray(sectionLinks.sourceSectionId, sectionIds));
      await db.delete(sectionLinks).where(inArray(sectionLinks.targetSectionId, sectionIds));
      await db.update(sections).set({ currentPublishedRevisionId: null }).where(inArray(sections.id, sectionIds));
      await db.delete(sectionRevisions).where(inArray(sectionRevisions.sectionId, sectionIds));
      await db.delete(sections).where(inArray(sections.id, sectionIds));
    }
    if (amendmentIds.length) await db.delete(amendments).where(inArray(amendments.id, amendmentIds));
    if (lawId) await db.delete(chapters).where(eq(chapters.lawId, lawId));
    if (draftFamilyLawId) await db.delete(laws).where(eq(laws.id, draftFamilyLawId));
    if (lawId) await db.delete(laws).where(eq(laws.id, lawId));
    if (legalFamilyId) await db.delete(legalFamilies).where(eq(legalFamilies.id, legalFamilyId));
    if (privateUserId) await db.delete(users).where(eq(users.id, privateUserId));
    if (loginUserId) await db.delete(users).where(eq(users.id, loginUserId));
  }
}

void main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });
