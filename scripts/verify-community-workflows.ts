import { randomUUID } from "node:crypto";
import { config } from "dotenv";
import { eq, inArray, or } from "drizzle-orm";

import { getDatabase } from "@/db/client";
import {
  chapters,
  communityActivity,
  communityAnswerHelpfulVotes,
  communityAnswers,
  communityCitations,
  communityModerationActions,
  communityProfileExpertise,
  communityProfiles,
  communityQuestionFollows,
  communityQuestions,
  communityQuestionTags,
  communityReplies,
  communityReports,
  legalFamilies,
  laws,
  referenceDocuments,
  sectionRevisions,
  sections,
  users,
} from "@/db/schema";
import {
  createCommunityAnswer,
  createCommunityComment,
  createCommunityQuestion,
  createCommunityReply,
  createCommunityReport,
  CommunityError,
  getCommunityProfile,
  getCommunityQuestion,
  getMyCommunityWorkspace,
  listCommunityCategories,
  listCommunityCitationTargets,
  listCommunityQuestions,
  listCommunityQuestionsForSection,
  moderateCommunityContent,
  saveReferenceDocument,
  toggleAnswerHelpful,
  toggleQuestionFollow,
  updateCommunityAnswer,
  updateCommunityProfile,
  updateCommunityQuestion,
  updateCommunityReply,
  voteCommunityResponse,
} from "@/modules/community/community";
import { createChapter, createLaw, createSection, getDraft, publishDraft, saveDraft } from "@/modules/legal/content";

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
  const [staff] = await db.select({ id: users.id }).from(users).limit(1);
  assert(staff, "Community verification requires the seeded test administrator.");
  const marker = randomUUID();
  let familyId: string | undefined;
  let lawId: string | undefined;
  let chapterId: string | undefined;
  let sectionId: string | undefined;
  let questionId: string | undefined;
  let bodyOnlyQuestionId: string | undefined;
  let answerId: string | undefined;
  let replyId: string | undefined;
  let referenceDocumentId: string | undefined;
  const commentIds: string[] = [];
  const participants: string[] = [];

  try {
    const authorId = randomUUID();
    const voterId = randomUUID();
    participants.push(authorId, voterId);
    await db.insert(users).values([
      { id: authorId, name: "Community author", email: `community-author-${marker}@example.test` },
      { id: voterId, name: "Community voter", email: `community-voter-${marker}@example.test` },
    ]);

    familyId = randomUUID();
    await db.insert(legalFamilies).values({
      id: familyId,
      title: `Community test family ${marker}`,
      slug: `community-test-family-${marker}`,
      createdBy: staff.id,
      updatedBy: staff.id,
    });
    lawId = (await createLaw({
      title: `Community Test Act ${marker}`,
      slug: `community-test-act-${marker}`,
      legalFamilyId: familyId,
      userId: staff.id,
    })).id;
    chapterId = (await createChapter({ lawId, chapterNumber: "1", title: "Community verification", sortOrder: 1, userId: staff.id })).id;
    sectionId = (await createSection({ lawId, chapterId, sectionNumber: "1", title: "Citation target", sortOrder: 1, userId: staff.id })).id;
    const draft = await getDraft(sectionId);
    assert(draft, "Expected a draft revision for the citation target.");
    await saveDraft({ lawId, sectionId, contentJson: documentWith("Published citation target."), userId: staff.id });
    await publishDraft({ sectionId, revisionId: draft.id, userId: staff.id });

    const [category] = await listCommunityCategories();
    assert(category, "Community categories were not seeded by the migration.");
    const bodyOnlyQuestion = await createCommunityQuestion({
      actorId: authorId,
      bodyJson: documentWith("How can a tenant document a landlord's refusal to make agreed repairs?"),
    });
    bodyOnlyQuestionId = bodyOnlyQuestion.id;
    const [persistedBodyOnlyQuestion] = await db
      .select({
        bodyText: communityQuestions.bodyText,
        categoryId: communityQuestions.categoryId,
        title: communityQuestions.title,
      })
      .from(communityQuestions)
      .where(eq(communityQuestions.id, bodyOnlyQuestion.id));
    assert(
      persistedBodyOnlyQuestion?.categoryId === null &&
        persistedBodyOnlyQuestion.bodyText.includes("landlord's refusal") &&
        persistedBodyOnlyQuestion.title.startsWith("How can a tenant"),
      "A body-only question did not persist with a derived preview title and no category.",
    );
    assert(
      (await listCommunityQuestions({ query: "landlord's refusal" })).some((item) => item.id === bodyOnlyQuestion.id),
      "A body-only question did not appear in the public Community list.",
    );
    const publicBodyOnlyQuestion = await getCommunityQuestion(bodyOnlyQuestion.slug);
    assert(
      publicBodyOnlyQuestion?.id === bodyOnlyQuestion.id &&
        publicBodyOnlyQuestion.categoryName === "General discussion" &&
        publicBodyOnlyQuestion.citations.length === 0 &&
        publicBodyOnlyQuestion.tags.length === 0,
      "A public visitor could not read the body-only question or optional metadata was unexpectedly required.",
    );
    const question = await createCommunityQuestion({
      actorId: authorId,
      bodyJson: documentWith("How should this published provision be applied in a practical case?"),
      categoryId: category.id,
      citationTargetIds: [sectionId],
      tags: ["compliance", "test"],
      title: "How should a published provision be applied in a practical case?",
    });
    questionId = question.id;
    const answer = await createCommunityAnswer({
      actorId: voterId,
      bodyJson: documentWith("A professional answer with a structured legal citation [1]."),
      citationTargetIds: [sectionId],
      questionId,
    });
    answerId = answer;
    replyId = await createCommunityReply({
      actorId: staff.id,
      answerId,
      bodyJson: documentWith("A single-level reply remains attached to the answer."),
      citationTargetIds: [sectionId],
      replyToUserId: voterId,
    });
    commentIds.push(await createCommunityComment({
      actorId: staff.id,
      body: "A question comment is not a response.",
      questionId,
    }));
    commentIds.push(await createCommunityComment({
      actorId: authorId,
      answerId,
      body: "An answer comment remains separate from replies.",
    }));
    const answerUpVote = await voteCommunityResponse({ actorId: authorId, targetId: answerId, targetType: "ANSWER", value: 1 });
    assert(answerUpVote.score === 1 && answerUpVote.value === 1, "Answer up-voting did not persist one vote.");
    const answerChangedVote = await voteCommunityResponse({ actorId: authorId, targetId: answerId, targetType: "ANSWER", value: -1 });
    assert(answerChangedVote.score === -1 && answerChangedVote.value === -1, "Answer vote change did not replace the prior vote.");
    const answerWithdrawnVote = await voteCommunityResponse({ actorId: authorId, targetId: answerId, targetType: "ANSWER", value: -1 });
    assert(answerWithdrawnVote.score === 0 && answerWithdrawnVote.value === 0, "Answer vote withdrawal did not remove the vote.");
    const replyUpVote = await voteCommunityResponse({ actorId: authorId, targetId: replyId, targetType: "REPLY", value: 1 });
    assert(replyUpVote.score === 1 && replyUpVote.value === 1, "Reply up-voting did not persist one vote.");
    const replyWithdrawnVote = await voteCommunityResponse({ actorId: authorId, targetId: replyId, targetType: "REPLY", value: 1 });
    assert(replyWithdrawnVote.score === 0 && replyWithdrawnVote.value === 0, "Reply vote withdrawal did not remove the vote.");
    await updateCommunityQuestion({
      actor: { id: authorId },
      bodyJson: documentWith("How should this published provision be applied in a practical case?"),
      categoryId: category.id,
      citationTargetIds: [sectionId],
      questionId,
      tags: ["compliance", "test"],
      title: "How should this published provision be applied in a practical case?",
    });
    await updateCommunityAnswer({
      actor: { id: voterId },
      answerId,
      bodyJson: documentWith("A professional answer with a structured legal citation."),
      citationTargetIds: [sectionId],
    });
    await updateCommunityReply({
      actor: { id: staff.id },
      bodyJson: documentWith("A single-level reply remains attached to the answer."),
      citationTargetIds: [sectionId],
      replyId,
    });
    await updateCommunityQuestion({
      actor: { id: staff.id },
      bodyJson: documentWith("An administrator must not overwrite this question."),
      categoryId: category.id,
      citationTargetIds: [sectionId],
      questionId,
      tags: [],
      title: "An administrator must not overwrite this question.",
    }).then(
      () => { throw new Error("A Super Admin edited another user's Community question."); },
      (error: unknown) => assert(
        error instanceof CommunityError && error.code === "not-content-owner",
        "Editing another user's Community question did not return an ownership error.",
      ),
    );
    await updateCommunityAnswer({
      actor: { id: authorId },
      answerId,
      bodyJson: documentWith("Another user must not edit this answer."),
      citationTargetIds: [],
    }).then(
      () => { throw new Error("A non-author edited a Community answer."); },
      (error: unknown) => assert(
        error instanceof CommunityError && error.code === "not-content-owner",
        "Editing another user's Community answer did not return an ownership error.",
      ),
    );
    const helpful = await toggleAnswerHelpful(staff.id, answerId);
    assert(helpful.helpful && helpful.helpfulCount === 1, "Helpful voting did not create one aggregate vote.");
    assert(await toggleQuestionFollow(staff.id, questionId), "Question following did not persist.");
    assert(await toggleQuestionFollow(voterId, questionId), "Question follow was not available to a regular Community member.");
    await createCommunityReport({ actorId: staff.id, reason: "OTHER", targetId: replyId, targetType: "REPLY" });
    await moderateCommunityContent({ action: "HIDE", moderatorId: staff.id, reason: "Verifier moderation check", targetId: replyId, targetType: "REPLY" });
    await moderateCommunityContent({ action: "RESTORE", moderatorId: staff.id, reason: "Verifier restore check", targetId: replyId, targetType: "REPLY" });

    referenceDocumentId = await saveReferenceDocument({
      actorId: staff.id,
      documentType: "Circular",
      issuingAuthority: "Verifier Authority",
      officialUrl: "https://example.test/community-reference",
      referenceNumber: "C-1",
      status: "PUBLISHED",
      title: `Community Reference ${marker}`,
    });
    await updateCommunityProfile({
      actorId: staff.id,
      expertise: ["Tax Expert"],
      profession: "Chartered Accountant",
      publicBio: "Community verifier profile.",
      userId: voterId,
      verified: true,
    });

    const detail = await getCommunityQuestion(question.slug, staff.id);
    assert(detail?.answers.length === 1, "Question detail did not return the published answer.");
    assert(detail.answers[0].replies.length === 1, "Reply nesting did not remain attached to one answer.");
    assert(detail.comments.length === 1 && detail.answers[0].comments.length === 1, "Question and answer comments were not kept separate from replies.");
    assert(detail.citations[0]?.sectionId === sectionId, "Question citation did not retain the permanent Section UUID.");
    assert(detail.answers[0].citations[0]?.sectionId === sectionId, "Answer citation did not retain the permanent Section UUID.");
    assert(
      detail.citations[0]?.href?.endsWith(`/sections/${sectionId}`),
      "A published Community citation did not resolve to the canonical Legal Library section route.",
    );
    assert(detail.answers[0].helpfulByViewer, "Helpful vote was not associated with the voting user.");
    assert(detail.followed, "Question follow state was not returned to the viewer.");
    const sectionDiscussions = await listCommunityQuestionsForSection(sectionId);
    assert(sectionDiscussions.length === 1 && sectionDiscussions[0]?.id === questionId, "Reader discussions did not include question, answer, and reply citations without duplicates.");
    const listedQuestion = (await listCommunityQuestions({ sectionId })).find((item) => item.id === questionId);
    assert(listedQuestion?.answerCount === 2, "Community index did not count an answer and its reply as responses.");
    assert((await listCommunityCitationTargets()).some((target) => target.id === referenceDocumentId), "Published Reference Document was not available to the citation composer.");
    const profile = await getCommunityProfile(voterId);
    assert(profile?.verified && profile.expertise.includes("Tax Expert"), "Professional profile verification or expertise was not retained.");
    const authorWorkspace = await getMyCommunityWorkspace(authorId);
    assert(
      authorWorkspace.counts.questions === 2 &&
        authorWorkspace.questions.some((item) => item.id === bodyOnlyQuestion.id) &&
        authorWorkspace.questions.some((item) => item.id === question.id),
      "My Questions did not return the author's persisted questions or correct total.",
    );
    const voterWorkspace = await getMyCommunityWorkspace(voterId);
    assert(
      voterWorkspace.counts.answers === 1 &&
        voterWorkspace.answers[0]?.questionId === question.id &&
        voterWorkspace.counts.following === 1 &&
        voterWorkspace.follows[0]?.id === question.id,
      "My Answers or Followed Questions did not return the authenticated user's own records.",
    );
    await db.update(sections).set({ sectionNumber: "1A" }).where(eq(sections.id, sectionId));
    const renumbered = await getCommunityQuestion(question.slug);
    assert(
      renumbered?.citations[0]?.href?.endsWith(`/sections/${sectionId}`),
      "A citation stopped resolving after the displayed section number changed.",
    );
    await db.update(sections).set({ currentPublishedRevisionId: null }).where(eq(sections.id, sectionId));
    const unavailable = await getCommunityQuestion(question.slug);
    assert(
      unavailable?.citations[0]?.href === null,
      "A Community citation exposed a provision after it was no longer published.",
    );
    console.log("Community workflow verification passed.");
  } finally {
    if (bodyOnlyQuestionId) {
      await db.delete(communityActivity).where(eq(communityActivity.targetId, bodyOnlyQuestionId));
      await db.delete(communityQuestions).where(eq(communityQuestions.id, bodyOnlyQuestionId));
    }
    if (questionId) {
      await db.delete(communityModerationActions).where(inArray(communityModerationActions.targetId, [questionId, answerId ?? "", replyId ?? ""]));
      await db.delete(communityReports).where(inArray(communityReports.targetId, [questionId, answerId ?? "", replyId ?? ""]));
      await db.delete(communityActivity).where(inArray(communityActivity.targetId, [questionId, answerId ?? "", replyId ?? ""]));
      if (commentIds.length) await db.delete(communityActivity).where(inArray(communityActivity.targetId, commentIds));
      await db.delete(communityCitations).where(orForQuestion(questionId, answerId, replyId));
      if (replyId) await db.delete(communityReplies).where(eq(communityReplies.id, replyId));
      if (answerId) {
        await db.delete(communityAnswerHelpfulVotes).where(eq(communityAnswerHelpfulVotes.answerId, answerId));
        await db.delete(communityAnswers).where(eq(communityAnswers.id, answerId));
      }
      await db.delete(communityQuestionFollows).where(eq(communityQuestionFollows.questionId, questionId));
      await db.delete(communityQuestionTags).where(eq(communityQuestionTags.questionId, questionId));
      await db.delete(communityQuestions).where(eq(communityQuestions.id, questionId));
    }
    if (referenceDocumentId) await db.delete(referenceDocuments).where(eq(referenceDocuments.id, referenceDocumentId));
    if (participants.length) {
      await db.delete(communityProfileExpertise).where(inArray(communityProfileExpertise.userId, participants));
      await db.delete(communityProfiles).where(inArray(communityProfiles.userId, participants));
      await db.delete(communityActivity).where(or(inArray(communityActivity.actorId, participants), inArray(communityActivity.targetId, participants)));
      await db.delete(users).where(inArray(users.id, participants));
    }
    if (sectionId) {
      await db.update(sections).set({ currentPublishedRevisionId: null }).where(eq(sections.id, sectionId));
      await db.delete(sectionRevisions).where(eq(sectionRevisions.sectionId, sectionId));
      await db.delete(sections).where(eq(sections.id, sectionId));
    }
    if (chapterId) await db.delete(chapters).where(eq(chapters.id, chapterId));
    if (lawId) await db.delete(laws).where(eq(laws.id, lawId));
    if (familyId) await db.delete(legalFamilies).where(eq(legalFamilies.id, familyId));
  }
}

function orForQuestion(questionId: string, answerId?: string, replyId?: string) {
  const clauses = [eq(communityCitations.questionId, questionId)];
  if (answerId) clauses.push(eq(communityCitations.answerId, answerId));
  if (replyId) clauses.push(eq(communityCitations.replyId, replyId));
  return clauses.length === 1 ? clauses[0] : or(...clauses);
}

void main().then(() => process.exit(0)).catch((error) => {
  console.error(error);
  process.exit(1);
});
