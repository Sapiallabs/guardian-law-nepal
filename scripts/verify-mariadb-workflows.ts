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
  laws,
  roles,
  sectionLinks,
  sectionRevisions,
  sections,
  users,
  userRoles,
} from "@/db/schema";
import { addAmendmentAction, createAmendment, createSectionLink, listPublishedAmendments, publishAmendment } from "@/modules/legal/amendments";
import { createChapter, createLaw, createSection, ensureEditableDraft, getCurrentPublishedRevision, getDraft, publishDraft, saveDraft } from "@/modules/legal/content";
import { searchPublishedLaw } from "@/modules/legal/search";
import { createAnnotation, getUserAnnotationsForRevision, getUserBookmarks, toggleBookmark } from "@/modules/legal/workspace";

config({ path: ".env.local", override: true });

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
  let lawId: string | undefined;
  let chapterId: string | undefined;
  let privateUserId: string | undefined;
  let loginUserId: string | undefined;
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

    const law = await createLaw({
      title: `MariaDB Act ${marker}`,
      shortTitle: `MDB ${marker}`,
      slug,
      instrumentYear: "2080",
      userId: superAdmin.id,
    });
    lawId = law.id;
    const chapter = await createChapter({ lawId, chapterNumber: "1", title: "प्रमाणिकरण अध्याय", sortOrder: 1, userId: superAdmin.id });
    chapterId = chapter.id;

    const section22 = await createSection({ lawId, chapterId, sectionNumber: "22", title: "Initial compliance", sortOrder: 1, userId: superAdmin.id });
    const section23 = await createSection({ lawId, chapterId, sectionNumber: "23", title: "Related procedure", sortOrder: 2, userId: superAdmin.id });
    sectionIds.push(section22.id, section23.id);
    const permanent22 = section22.id;
    const permanent23 = section23.id;

    const initialDraft = await getDraft(section22.id);
    assert(initialDraft, "Section 22 initial draft is missing.");
    const nepaliText = "नेपाल कानुनको प्रमाणिकरण पाठ र देवनागरी परीक्षण।";
    const initialDocument = documentWith(nepaliText);
    await saveDraft({ lawId, sectionId: section22.id, contentJson: initialDocument, userId: superAdmin.id });
    await publishDraft({ sectionId: section22.id, revisionId: initialDraft.id, userId: superAdmin.id });
    const revision1 = await getCurrentPublishedRevision(section22.id);
    assert(revision1?.id === initialDraft.id && revision1.contentText.includes("देवनागरी"), "Revision 1 was not published with Unicode text.");
    assert(JSON.stringify(revision1.contentJson) === JSON.stringify(initialDocument), "Tiptap JSON did not round-trip through MariaDB.");

    const section23Draft = await getDraft(section23.id);
    assert(section23Draft, "Section 23 draft is missing.");
    await saveDraft({ lawId, sectionId: section23.id, contentJson: documentWith("Published procedure text."), userId: superAdmin.id });
    await publishDraft({ sectionId: section23.id, revisionId: section23Draft.id, userId: superAdmin.id });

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

    assert((await searchPublishedLaw(law.title)).some((result) => result.lawSlug === slug), "Act-title search failed.");
    assert((await searchPublishedLaw("Initial compliance")).some((result) => result.sectionId === section22.id), "Section-title search failed.");
    assert((await searchPublishedLaw("Modified Section 22 legal text")).some((result) => result.sectionId === section22.id), "Legal-text search failed.");
    assert((await searchPublishedLaw("22A")).some((result) => result.sectionId === section22A.id), "Exact short section-number search failed.");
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

    console.log("MariaDB workflow verification passed.");
  } finally {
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
    if (lawId) await db.delete(laws).where(eq(laws.id, lawId));
    if (privateUserId) await db.delete(users).where(eq(users.id, privateUserId));
    if (loginUserId) await db.delete(users).where(eq(users.id, loginUserId));
  }
}

void main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });
