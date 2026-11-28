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
  communityActivity,
  communityAnswerHelpfulVotes,
  communityAnswers,
  communityCitations,
  communityQuestionFollows,
  communityQuestionTags,
  communityQuestions,
  communityReplies,
  editorNotes,
  legalFamilies,
  laws,
  recentViews,
  sectionLinks,
  sectionReorderAuditEvents,
  sectionRevisions,
  sections,
  userRoles,
  users,
  verifications,
} from "@/db/schema";
import { provisioningAuth } from "@/modules/auth/auth";
import { assignSingleRole, seedRolesAndPermissions } from "@/modules/auth/seed";
import { ROLE_KEYS, type RoleKey } from "@/modules/auth/rbac";
import {
  createChapter,
  createLaw,
  createSection,
  getDraft,
  publishDraft,
  saveDraft,
} from "@/modules/legal/content";
import { createLegalFamily } from "@/modules/legal/families";
import { createSectionLink } from "@/modules/legal/amendments";
import { getServerEnvironment } from "@/lib/env.server";

config({ path: ".env.local", override: false });

const fixtureEmails = [
  "e2e-super@guardian-law.test",
  "e2e-editor@guardian-law.test",
  "e2e-reader@guardian-law.test",
];

const fixtureLawSlugs = [
  "e2e-companies-act",
  "e2e-registration-rule",
  "e2e-draft-directive",
];

function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}

function documentWith(text: string) {
  return {
    type: "doc",
    content: [{ type: "paragraph", content: [{ type: "text", text }] }],
  };
}

function assertSafeE2EEnvironment() {
  if (process.env.E2E_TEST_MODE !== "1") {
    throw new Error("E2E_TEST_MODE=1 is required for the browser fixture.");
  }
  const password = process.env.E2E_TEST_PASSWORD;
  if (!password || password.length < 32) {
    throw new Error("A generated E2E_TEST_PASSWORD is required for the browser fixture.");
  }

  const environment = getServerEnvironment();
  const databaseUrl = new URL(environment.DATABASE_URL);
  const loopbackHosts = new Set(["127.0.0.1", "localhost", "::1"]);
  const databaseName = databaseUrl.pathname.replace(/^\//, "").toLowerCase();
  if (!loopbackHosts.has(databaseUrl.hostname) || !databaseName.includes("test")) {
    throw new Error("Browser fixtures may run only against a loopback MariaDB database whose name includes 'test'.");
  }
  return { password };
}

async function cleanupFixture() {
  const db = getDatabase();
  const fixtureUsers = await db
    .select({ id: users.id })
    .from(users)
    .where(inArray(users.email, fixtureEmails));
  const userIds = fixtureUsers.map((user) => user.id);
  const fixtureQuestions = userIds.length
    ? await db
      .select({ id: communityQuestions.id })
      .from(communityQuestions)
      .where(inArray(communityQuestions.authorId, userIds))
    : [];
  const questionIds = fixtureQuestions.map((question) => question.id);
  const fixtureAnswers = userIds.length || questionIds.length
    ? await db
      .select({ id: communityAnswers.id })
      .from(communityAnswers)
      .where(or(
        userIds.length ? inArray(communityAnswers.authorId, userIds) : undefined,
        questionIds.length ? inArray(communityAnswers.questionId, questionIds) : undefined,
      ))
    : [];
  const answerIds = fixtureAnswers.map((answer) => answer.id);
  const fixtureReplies = userIds.length || answerIds.length
    ? await db
      .select({ id: communityReplies.id })
      .from(communityReplies)
      .where(or(
        userIds.length ? inArray(communityReplies.authorId, userIds) : undefined,
        answerIds.length ? inArray(communityReplies.answerId, answerIds) : undefined,
      ))
    : [];
  const replyIds = fixtureReplies.map((reply) => reply.id);
  const fixtureLaws = await db
    .select({ id: laws.id })
    .from(laws)
    .where(inArray(laws.slug, fixtureLawSlugs));
  const lawIds = fixtureLaws.map((law) => law.id);
  const fixtureSections = lawIds.length
    ? await db
      .select({ id: sections.id })
      .from(sections)
      .where(inArray(sections.lawId, lawIds))
    : [];
  const sectionIds = fixtureSections.map((section) => section.id);
  const fixtureAmendments = lawIds.length
    ? await db
      .select({ id: amendments.id })
      .from(amendments)
      .where(inArray(amendments.lawId, lawIds))
    : [];
  const amendmentIds = fixtureAmendments.map((amendment) => amendment.id);

  if (replyIds.length || answerIds.length || questionIds.length) {
    await db.delete(communityCitations).where(or(
      replyIds.length ? inArray(communityCitations.replyId, replyIds) : undefined,
      answerIds.length ? inArray(communityCitations.answerId, answerIds) : undefined,
      questionIds.length ? inArray(communityCitations.questionId, questionIds) : undefined,
    ));
  }
  if (replyIds.length) {
    await db.delete(communityReplies).where(inArray(communityReplies.id, replyIds));
  }
  if (answerIds.length) {
    await db.delete(communityAnswerHelpfulVotes).where(inArray(communityAnswerHelpfulVotes.answerId, answerIds));
    await db.delete(communityAnswers).where(inArray(communityAnswers.id, answerIds));
  }
  if (questionIds.length) {
    await db.delete(communityQuestionFollows).where(inArray(communityQuestionFollows.questionId, questionIds));
    await db.delete(communityQuestionTags).where(inArray(communityQuestionTags.questionId, questionIds));
    await db.delete(communityQuestions).where(inArray(communityQuestions.id, questionIds));
  }
  if (userIds.length) {
    await db.delete(communityActivity).where(inArray(communityActivity.actorId, userIds));
  }

  if (userIds.length) {
    await db
      .delete(annotationComments)
      .where(inArray(annotationComments.userId, userIds));
  }
  if (sectionIds.length || userIds.length) {
    await db
      .delete(annotations)
      .where(
        or(
          sectionIds.length ? inArray(annotations.sectionId, sectionIds) : undefined,
          userIds.length ? inArray(annotations.userId, userIds) : undefined,
        ),
      );
    await db
      .delete(bookmarks)
      .where(
        or(
          sectionIds.length ? inArray(bookmarks.sectionId, sectionIds) : undefined,
          userIds.length ? inArray(bookmarks.userId, userIds) : undefined,
        ),
      );
    await db
      .delete(recentViews)
      .where(
        or(
          sectionIds.length ? inArray(recentViews.sectionId, sectionIds) : undefined,
          userIds.length ? inArray(recentViews.userId, userIds) : undefined,
        ),
      );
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
  }
  if (lawIds.length) {
    await db.delete(editorNotes).where(inArray(editorNotes.lawId, lawIds));
    await db
      .delete(sectionReorderAuditEvents)
      .where(inArray(sectionReorderAuditEvents.lawId, lawIds));
  }
  if (amendmentIds.length) {
    await db
      .delete(amendmentActions)
      .where(inArray(amendmentActions.amendmentId, amendmentIds));
  }
  if (lawIds.length) {
    await db.delete(amendments).where(inArray(amendments.lawId, lawIds));
  }
  if (sectionIds.length) {
    await db
      .update(sections)
      .set({ currentPublishedRevisionId: null })
      .where(inArray(sections.id, sectionIds));
    await db
      .delete(sectionRevisions)
      .where(inArray(sectionRevisions.sectionId, sectionIds));
    await db.delete(sections).where(inArray(sections.id, sectionIds));
  }
  if (lawIds.length) {
    await db.delete(chapters).where(inArray(chapters.lawId, lawIds));
    await db.delete(laws).where(inArray(laws.id, lawIds));
  }

  const fixtureFamilies = await db
    .select({ id: legalFamilies.id })
    .from(legalFamilies)
    .where(eq(legalFamilies.slug, "e2e-commercial-law"));
  if (fixtureFamilies.length) {
    await db
      .delete(legalFamilies)
      .where(inArray(legalFamilies.id, fixtureFamilies.map((family) => family.id)));
  }
  if (userIds.length) {
    await db.delete(userRoles).where(inArray(userRoles.userId, userIds));
    await db.delete(users).where(inArray(users.id, userIds));
  }
  await db.delete(verifications).where(inArray(verifications.identifier, fixtureEmails));
}

async function provisionUser(input: {
  email: string;
  name: string;
  password: string;
  role: RoleKey;
}) {
  await provisioningAuth.api.signUpEmail({
    body: {
      email: input.email,
      name: input.name,
      password: input.password,
    },
  });
  const [user] = await getDatabase()
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1);
  assert(user, "The E2E user could not be provisioned.");
  await assignSingleRole(user.id, input.role);
  return user;
}

async function publishSection(input: {
  contentText: string;
  lawId: string;
  sectionId: string;
  userId: string;
}) {
  const draft = await getDraft(input.sectionId);
  assert(draft, "The E2E section draft is missing.");
  await saveDraft({
    lawId: input.lawId,
    sectionId: input.sectionId,
    contentJson: documentWith(input.contentText),
    userId: input.userId,
  });
  const ready = await getDraft(input.sectionId);
  assert(ready, "The E2E section draft could not be saved.");
  await publishDraft({
    sectionId: input.sectionId,
    revisionId: ready.id,
    userId: input.userId,
  });
}

async function seedFixture() {
  const { password } = assertSafeE2EEnvironment();
  await cleanupFixture();
  await seedRolesAndPermissions();

  const superAdmin = await provisionUser({
    email: fixtureEmails[0],
    name: "E2E Super Admin",
    password,
    role: ROLE_KEYS.superAdmin,
  });
  await provisionUser({
    email: fixtureEmails[1],
    name: "E2E Content Editor",
    password,
    role: ROLE_KEYS.contentEditor,
  });
  await provisionUser({
    email: fixtureEmails[2],
    name: "E2E General User",
    password,
    role: ROLE_KEYS.generalUser,
  });

  const family = await createLegalFamily({
    title: "E2E Commercial Law",
    slug: "e2e-commercial-law",
    description: "Deterministic browser-test legal family.",
    userId: superAdmin.id,
  });
  const sourceLaw = await createLaw({
    title: "E2E Companies Act 2082",
    slug: "e2e-companies-act",
    legalFamilyId: family.id,
    instrumentType: "ACT",
    provisionLabel: "Section",
    userId: superAdmin.id,
  });
  const targetLaw = await createLaw({
    title: "E2E Registration Rule 2082",
    slug: "e2e-registration-rule",
    legalFamilyId: family.id,
    instrumentType: "RULE",
    provisionLabel: "Rule",
    userId: superAdmin.id,
  });
  const draftLaw = await createLaw({
    title: "E2E Draft draftonlyterm Directive",
    slug: "e2e-draft-directive",
    instrumentType: "DIRECTIVE",
    provisionLabel: "Directive",
    userId: superAdmin.id,
  });

  const sourceChapter = await createChapter({
    lawId: sourceLaw.id,
    chapterNumber: "1",
    title: "Incorporation",
    sortOrder: 1,
    userId: superAdmin.id,
  });
  const targetChapter = await createChapter({
    lawId: targetLaw.id,
    chapterNumber: "1",
    title: "Registration procedure",
    sortOrder: 1,
    userId: superAdmin.id,
  });
  const draftChapter = await createChapter({
    lawId: draftLaw.id,
    chapterNumber: "1",
    title: "Draft-only procedure",
    sortOrder: 1,
    userId: superAdmin.id,
  });

  const sourceSection = await createSection({
    lawId: sourceLaw.id,
    chapterId: sourceChapter.id,
    sectionNumber: "1",
    title: "Registration",
    sortOrder: 1,
    userId: superAdmin.id,
  });
  const targetSection = await createSection({
    lawId: targetLaw.id,
    chapterId: targetChapter.id,
    sectionNumber: "3",
    title: "Registration procedure",
    sortOrder: 1,
    userId: superAdmin.id,
  });
  const draftSection = await createSection({
    lawId: draftLaw.id,
    chapterId: draftChapter.id,
    sectionNumber: "4",
    title: "Unpublished E2E procedure",
    sortOrder: 1,
    userId: superAdmin.id,
  });

  await publishSection({
    lawId: sourceLaw.id,
    sectionId: sourceSection.id,
    userId: superAdmin.id,
    contentText: "Registration e2e phrase appears once. Registration e2e phrase appears twice. uniquee2ekeyword नेपाली कानुन परीक्षण।",
  });
  await publishSection({
    lawId: targetLaw.id,
    sectionId: targetSection.id,
    userId: superAdmin.id,
    contentText: "The registration rule explains the required procedure.",
  });
  await createSectionLink({
    sourceSectionId: sourceSection.id,
    targetSectionId: targetSection.id,
    linkText: "Registration procedure",
    editorDescription: "Browser-test companion rule.",
    userId: superAdmin.id,
  });
  await createSectionLink({
    sourceSectionId: sourceSection.id,
    targetSectionId: draftSection.id,
    linkText: "Draft-only companion",
    userId: superAdmin.id,
  });

  console.log("Authenticated E2E fixture seeded.");
}

async function main() {
  const command = process.argv[2];
  assertSafeE2EEnvironment();
  if (command === "seed") {
    await seedFixture();
    return;
  }
  if (command === "cleanup") {
    await cleanupFixture();
    console.log("Authenticated E2E fixture cleaned.");
    return;
  }
  throw new Error("Use `seed` or `cleanup` with the E2E fixture script.");
}

void main().then(
  () => process.exit(0),
  (error) => {
    console.error(error);
    process.exit(1);
  },
);
