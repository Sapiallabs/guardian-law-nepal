import "server-only";

import { randomUUID } from "crypto";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  like,
  or,
  sql,
} from "drizzle-orm";

import { getDatabase } from "@/db/client";
import {
  communityActivity,
  communityAnswerHelpfulVotes,
  communityAnswers,
  communityComments,
  communityCategories,
  communityCitations,
  communityProfileExpertise,
  communityProfiles,
  communityQuestionFollows,
  communityQuestionLikes,
  communityQuestionViews,
  communityQuestions,
  communityQuestionTags,
  communityReplies,
  communityReplyVotes,
  communityReports,
  communityModerationActions,
  communityTags,
  laws,
  referenceDocuments,
  sectionRevisions,
  sections,
  users,
} from "@/db/schema";
import { createUrlSlug } from "@/modules/legal/slugs";
import { resolveCommunityCitationNavigation } from "./citation-navigation";
import { isCommunityContentOwner } from "./ownership";
import {
  parseCommunityContent,
  type CommunityRichNode,
} from "./content";
import {
  deriveCommunityQuestionTitle,
  withoutCommunityCitationMarkers,
} from "./question-title";

export {
  deriveCommunityQuestionTitle,
  withoutCommunityCitationMarkers,
} from "./question-title";

export const communityContentStatuses = ["PUBLISHED", "HIDDEN", "REMOVED"] as const;
export type CommunityContentStatus = (typeof communityContentStatuses)[number];
export type CommunityTargetType = "ANSWER" | "QUESTION" | "REPLY";

export class CommunityError extends Error {
  constructor(public readonly code: string) {
    super(code);
    this.name = "CommunityError";
  }
}

export type CommunityActor = {
  id: string;
};

export type CommunityCitationTarget = {
  detail: string;
  id: string;
  kind: "DOCUMENT" | "SECTION";
  label: string;
};

type CitationOwner = {
  answerId?: string;
  questionId?: string;
  replyId?: string;
};

const questionCardSelect = {
  authorId: users.id,
  authorImage: users.image,
  authorName: users.name,
  bodyText: communityQuestions.bodyText,
  categoryName: sql<string>`COALESCE(${communityCategories.name}, 'General discussion')`,
  categorySlug: communityCategories.slug,
  id: communityQuestions.id,
  answerCount: communityQuestions.answerCount,
  createdAt: communityQuestions.createdAt,
  lastActivityAt: communityQuestions.lastActivityAt,
  slug: communityQuestions.slug,
  title: communityQuestions.title,
  updatedAt: communityQuestions.updatedAt,
  viewCount: communityQuestions.viewCount,
};

function normalizeTargetIds(ids: readonly string[]) {
  const unique = [...new Set(ids.filter((id) => /^[0-9a-f-]{36}$/i.test(id)))];
  if (unique.length > 20) throw new CommunityError("too-many-citations");
  return unique;
}

function normalizeTags(tags: readonly string[]) {
  return [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))]
    .map((tag) => tag.slice(0, 80))
    .slice(0, 8);
}

function questionSlug(title: string) {
  const base = createUrlSlug(title) || "question";
  return `${base.slice(0, 210)}-${randomUUID().slice(0, 8)}`;
}

function isVisibleStatus(status: string) {
  return status === "PUBLISHED";
}

async function recordActivity(input: {
  action: string;
  actorId?: string;
  targetId?: string;
  targetType: string;
  metadata?: Record<string, unknown>;
}) {
  await getDatabase().insert(communityActivity).values({
    action: input.action,
    actorId: input.actorId ?? null,
    id: randomUUID(),
    metadata: input.metadata ?? null,
    targetId: input.targetId ?? null,
    targetType: input.targetType,
  });
}

async function enforceRateLimit(actorId: string, action: string, limit: number) {
  const since = new Date(Date.now() - 10 * 60 * 1000);
  const [row] = await getDatabase()
    .select({ total: count() })
    .from(communityActivity)
    .where(
      and(
        eq(communityActivity.actorId, actorId),
        eq(communityActivity.action, action),
        gte(communityActivity.createdAt, since),
      ),
    );
  if ((row?.total ?? 0) >= limit) throw new CommunityError("rate-limited");
}

async function insertTags(questionId: string, values: readonly string[]) {
  const db = getDatabase();
  for (const name of normalizeTags(values)) {
    const slug = createUrlSlug(name);
    if (!slug) continue;
    await db
      .insert(communityTags)
      .values({ id: randomUUID(), name, slug })
      .onDuplicateKeyUpdate({ set: { slug: sql`slug` } });
    const [tag] = await db
      .select({ id: communityTags.id })
      .from(communityTags)
      .where(eq(communityTags.slug, slug))
      .limit(1);
    if (tag) {
      await db
        .insert(communityQuestionTags)
        .values({ questionId, tagId: tag.id })
        .onDuplicateKeyUpdate({ set: { questionId: sql`question_id` } });
    }
  }
}

async function insertCitations(
  owner: CitationOwner,
  selectedIds: readonly string[],
  sortOrderByTargetId?: ReadonlyMap<string, number>,
) {
  const ids = normalizeTargetIds(selectedIds);
  if (!ids.length) return;
  const db = getDatabase();
  const [sectionRows, documentRows] = await Promise.all([
    db
      .select({
        id: sections.id,
        instrumentTitle: laws.title,
        lawSlug: laws.slug,
        provisionLabel: laws.provisionLabel,
        revisionId: sectionRevisions.id,
        sectionNumber: sections.sectionNumber,
        sectionTitle: sections.title,
      })
      .from(sections)
      .innerJoin(laws, eq(sections.lawId, laws.id))
      .innerJoin(
        sectionRevisions,
        and(
          eq(sectionRevisions.id, sections.currentPublishedRevisionId),
          eq(sectionRevisions.status, "PUBLISHED"),
        ),
      )
      .where(inArray(sections.id, ids)),
    db
      .select({
        id: referenceDocuments.id,
        referenceNumber: referenceDocuments.referenceNumber,
        title: referenceDocuments.title,
      })
      .from(referenceDocuments)
      .where(
        and(
          inArray(referenceDocuments.id, ids),
          eq(referenceDocuments.status, "PUBLISHED"),
        ),
      ),
  ]);
  const sectionsById = new Map(sectionRows.map((row) => [row.id, row]));
  const documentsById = new Map(documentRows.map((row) => [row.id, row]));
  if (sectionsById.size + documentsById.size !== ids.length) {
    throw new CommunityError("citation-target-not-found");
  }

  await db.insert(communityCitations).values(
    ids.map((id, index) => {
      const sortOrder = sortOrderByTargetId?.get(id) ?? index;
      const section = sectionsById.get(id);
      if (section) {
        return {
          ...owner,
          id: randomUUID(),
          instrumentTitleSnapshot: section.instrumentTitle,
          lawSlugSnapshot: section.lawSlug,
          kind: "SECTION",
          provisionLabelSnapshot: section.provisionLabel,
          sectionId: section.id,
          sectionNumberSnapshot: section.sectionNumber,
          sectionRevisionId: section.revisionId,
          sectionTitleSnapshot: section.sectionTitle,
          sortOrder,
        };
      }
      const document = documentsById.get(id);
      if (!document) throw new CommunityError("citation-target-not-found");
      return {
        ...owner,
        documentReferenceSnapshot: document.referenceNumber,
        documentTitleSnapshot: document.title,
        id: randomUUID(),
        instrumentTitleSnapshot: document.title,
        kind: "DOCUMENT",
        referenceDocumentId: document.id,
        sortOrder,
      };
    }),
  );
}

async function citationsFor(input: {
  answerIds?: readonly string[];
  questionIds?: readonly string[];
  replyIds?: readonly string[];
}) {
  const clauses = [
    input.questionIds?.length
      ? inArray(communityCitations.questionId, [...input.questionIds])
      : undefined,
    input.answerIds?.length
      ? inArray(communityCitations.answerId, [...input.answerIds])
      : undefined,
    input.replyIds?.length
      ? inArray(communityCitations.replyId, [...input.replyIds])
      : undefined,
  ].filter(Boolean);
  if (!clauses.length) return [];
  return getDatabase()
    .select()
    .from(communityCitations)
    .where(or(...clauses))
    .orderBy(asc(communityCitations.sortOrder));
}

/** One grouped query adds threaded replies to the persisted direct-answer
 * count, avoiding a query per question card. */
async function withTotalResponseCounts<T extends { answerCount: number; id: string }>(rows: readonly T[]) {
  if (!rows.length) return [...rows];
  const replyCounts = await getDatabase()
    .select({ questionId: communityAnswers.questionId, total: count(communityReplies.id) })
    .from(communityReplies)
    .innerJoin(communityAnswers, eq(communityReplies.answerId, communityAnswers.id))
    .where(and(
      inArray(communityAnswers.questionId, rows.map((row) => row.id)),
      eq(communityAnswers.status, "PUBLISHED"),
      eq(communityReplies.status, "PUBLISHED"),
    ))
    .groupBy(communityAnswers.questionId);
  const repliesByQuestion = new Map(replyCounts.map((row) => [row.questionId, Number(row.total)]));
  return rows.map((row) => ({ ...row, answerCount: row.answerCount + (repliesByQuestion.get(row.id) ?? 0) }));
}

async function withQuestionLikeCounts<T extends { id: string }>(rows: readonly T[]) {
  if (!rows.length) return [...rows];
  const counts = await getDatabase().select({ questionId: communityQuestionLikes.questionId, total: count() }).from(communityQuestionLikes).where(inArray(communityQuestionLikes.questionId, rows.map((row) => row.id))).groupBy(communityQuestionLikes.questionId);
  const byQuestion = new Map(counts.map((row) => [row.questionId, Number(row.total)]));
  return rows.map((row) => ({ ...row, likeCount: byQuestion.get(row.id) ?? 0 }));
}

/**
 * The compact Community index shows who most recently contributed rather than
 * treating a vote or a stale denormalized timestamp as discussion activity.
 * Answers, replies, and comments each remain separate records, but are folded
 * into one small index-friendly summary for every question card.
 */
async function withLatestDiscussionActivity<T extends {
  authorId: string;
  authorImage: string | null;
  authorName: string;
  id: string;
  lastActivityAt: Date;
}>(rows: readonly T[]) {
  if (!rows.length) return [...rows];
  const questionIds = rows.map((row) => row.id);
  const db = getDatabase();
  const [answers, replies, directComments, answerComments] = await Promise.all([
    db
      .select({ questionId: communityAnswers.questionId, authorId: users.id, authorImage: users.image, authorName: users.name, createdAt: communityAnswers.createdAt })
      .from(communityAnswers)
      .innerJoin(users, eq(communityAnswers.authorId, users.id))
      .where(and(inArray(communityAnswers.questionId, questionIds), eq(communityAnswers.status, "PUBLISHED"))),
    db
      .select({ questionId: communityAnswers.questionId, authorId: users.id, authorImage: users.image, authorName: users.name, createdAt: communityReplies.createdAt })
      .from(communityReplies)
      .innerJoin(communityAnswers, eq(communityReplies.answerId, communityAnswers.id))
      .innerJoin(users, eq(communityReplies.authorId, users.id))
      .where(and(inArray(communityAnswers.questionId, questionIds), eq(communityAnswers.status, "PUBLISHED"), eq(communityReplies.status, "PUBLISHED"))),
    db
      .select({ questionId: communityComments.questionId, authorId: users.id, authorImage: users.image, authorName: users.name, createdAt: communityComments.createdAt })
      .from(communityComments)
      .innerJoin(users, eq(communityComments.authorId, users.id))
      .where(and(inArray(communityComments.questionId, questionIds), eq(communityComments.status, "PUBLISHED"))),
    db
      .select({ questionId: communityAnswers.questionId, authorId: users.id, authorImage: users.image, authorName: users.name, createdAt: communityComments.createdAt })
      .from(communityComments)
      .innerJoin(communityAnswers, eq(communityComments.answerId, communityAnswers.id))
      .innerJoin(users, eq(communityComments.authorId, users.id))
      .where(and(inArray(communityAnswers.questionId, questionIds), eq(communityAnswers.status, "PUBLISHED"), eq(communityComments.status, "PUBLISHED"))),
  ]);
  const newest = new Map<string, {
    authorId: string;
    authorImage: string | null;
    authorName: string;
    createdAt: Date;
  }>();
  for (const item of [...answers, ...replies, ...directComments, ...answerComments]) {
    if (!item.questionId) continue;
    const current = newest.get(item.questionId);
    if (!current || item.createdAt > current.createdAt) newest.set(item.questionId, item);
  }
  return rows.map((row) => {
    const activity = newest.get(row.id);
    return {
      ...row,
      lastActivityAt: activity && activity.createdAt > row.lastActivityAt ? activity.createdAt : row.lastActivityAt,
      latestResponderId: activity?.authorId ?? row.authorId,
      latestResponderImage: activity?.authorImage ?? row.authorImage,
      latestResponderName: activity?.authorName ?? row.authorName,
    };
  });
}

type CitationSource = {
  kind: string;
  sectionId: string | null;
  referenceDocumentId: string | null;
};

function citationSourceId(citation: CitationSource) {
  return citation.kind === "SECTION"
    ? citation.sectionId
    : citation.referenceDocumentId;
}

/**
 * Existing citations are immutable references. Editing a post must not erase
 * a prior, now-unavailable published provision simply because it is no longer
 * offered as a new citation target.
 */
async function replaceCitations(owner: CitationOwner, selectedIds: readonly string[]) {
  const ids = normalizeTargetIds(selectedIds);
  const existing = await citationsFor({
    answerIds: owner.answerId ? [owner.answerId] : undefined,
    questionIds: owner.questionId ? [owner.questionId] : undefined,
    replyIds: owner.replyId ? [owner.replyId] : undefined,
  });
  const existingBySourceId = new Map(
    existing.flatMap((citation) => {
      const sourceId = citationSourceId(citation);
      return sourceId ? [[sourceId, citation] as const] : [];
    }),
  );
  const selected = new Set(ids);
  const toRemove = existing.filter((citation) => {
    const sourceId = citationSourceId(citation);
    return !sourceId || !selected.has(sourceId);
  });
  if (toRemove.length) {
    await getDatabase()
      .delete(communityCitations)
      .where(inArray(communityCitations.id, toRemove.map((citation) => citation.id)));
  }
  await Promise.all(
    ids.flatMap((sourceId, sortOrder) => {
      const citation = existingBySourceId.get(sourceId);
      return citation
        ? [
            getDatabase()
              .update(communityCitations)
              .set({ sortOrder })
              .where(eq(communityCitations.id, citation.id)),
          ]
        : [];
    }),
  );
  const newIds = ids.filter((id) => !existingBySourceId.has(id));
  await insertCitations(
    owner,
    newIds,
    new Map(ids.map((id, sortOrder) => [id, sortOrder])),
  );
}

type CitationNavigationInput = CitationSource & {
  sectionRevisionId: string | null;
};

/**
 * Resolve links from the present Legal Library, not citation snapshots. The
 * permanent section ID keeps a citation valid through renumbering and an
 * amended law slug; only published content receives a reader href.
 */
async function withCitationNavigation<T extends CitationNavigationInput>(citations: readonly T[]) {
  const sectionIds = [...new Set(citations.flatMap((citation) =>
    citation.kind === "SECTION" && citation.sectionId ? [citation.sectionId] : [],
  ))];
  const documentIds = [...new Set(citations.flatMap((citation) =>
    citation.kind === "DOCUMENT" && citation.referenceDocumentId
      ? [citation.referenceDocumentId]
      : [],
  ))];
  const db = getDatabase();
  const [publishedSections, publishedDocuments] = await Promise.all([
    sectionIds.length
      ? db
          .select({
            id: sections.id,
            lawSlug: laws.slug,
            status: sections.status,
          })
          .from(sections)
          .innerJoin(laws, eq(sections.lawId, laws.id))
          .innerJoin(
            sectionRevisions,
            and(
              eq(sectionRevisions.id, sections.currentPublishedRevisionId),
              eq(sectionRevisions.status, "PUBLISHED"),
            ),
          )
          .where(inArray(sections.id, sectionIds))
      : Promise.resolve([]),
    documentIds.length
      ? db
          .select({ id: referenceDocuments.id })
          .from(referenceDocuments)
          .where(
            and(
              inArray(referenceDocuments.id, documentIds),
              eq(referenceDocuments.status, "PUBLISHED"),
            ),
          )
      : Promise.resolve([]),
  ]);
  const sectionsById = new Map(publishedSections.map((section) => [section.id, section]));
  const publishedDocumentIds = new Set(publishedDocuments.map((document) => document.id));

  return citations.map((citation) => ({
    ...citation,
    ...resolveCommunityCitationNavigation(
      citation,
      citation.sectionId ? sectionsById.get(citation.sectionId) : undefined,
      Boolean(citation.referenceDocumentId && publishedDocumentIds.has(citation.referenceDocumentId)),
    ),
  }));
}

function citationsByOwner<T extends { answerId: string | null; questionId: string | null; replyId: string | null }>(
  citations: readonly T[],
) {
  const byQuestion = new Map<string, T[]>();
  const byAnswer = new Map<string, T[]>();
  const byReply = new Map<string, T[]>();
  for (const citation of citations) {
    if (citation.questionId) {
      byQuestion.set(citation.questionId, [...(byQuestion.get(citation.questionId) ?? []), citation]);
    }
    if (citation.answerId) {
      byAnswer.set(citation.answerId, [...(byAnswer.get(citation.answerId) ?? []), citation]);
    }
    if (citation.replyId) {
      byReply.set(citation.replyId, [...(byReply.get(citation.replyId) ?? []), citation]);
    }
  }
  return { byAnswer, byQuestion, byReply };
}

async function expertiseByUser(userIds: readonly string[]) {
  if (!userIds.length) return new Map<string, string[]>();
  const rows = await getDatabase()
    .select()
    .from(communityProfileExpertise)
    .where(inArray(communityProfileExpertise.userId, [...new Set(userIds)]));
  const map = new Map<string, string[]>();
  for (const row of rows) {
    map.set(row.userId, [...(map.get(row.userId) ?? []), row.expertise]);
  }
  return map;
}

export async function listCommunityCategories() {
  return getDatabase()
    .select()
    .from(communityCategories)
    .where(eq(communityCategories.isActive, true))
    .orderBy(asc(communityCategories.sortOrder), asc(communityCategories.name));
}

export async function listCommunityCitationTargets(): Promise<CommunityCitationTarget[]> {
  const db = getDatabase();
  const [sectionRows, documents] = await Promise.all([
    db
      .select({
        id: sections.id,
        lawTitle: laws.title,
        provisionLabel: laws.provisionLabel,
        sectionNumber: sections.sectionNumber,
        sectionTitle: sections.title,
      })
      .from(sections)
      .innerJoin(laws, eq(sections.lawId, laws.id))
      .innerJoin(
        sectionRevisions,
        and(
          eq(sectionRevisions.id, sections.currentPublishedRevisionId),
          eq(sectionRevisions.status, "PUBLISHED"),
        ),
      )
      .orderBy(asc(laws.title), asc(sections.sortOrder))
      .limit(500),
    db
      .select({
        id: referenceDocuments.id,
        referenceNumber: referenceDocuments.referenceNumber,
        title: referenceDocuments.title,
        type: referenceDocuments.documentType,
      })
      .from(referenceDocuments)
      .where(eq(referenceDocuments.status, "PUBLISHED"))
      .orderBy(asc(referenceDocuments.title)),
  ]);
  return [
    ...sectionRows.map((row) => ({
      detail: `${row.lawTitle} · ${row.provisionLabel} ${row.sectionNumber}`,
      id: row.id,
      kind: "SECTION" as const,
      label: `${row.provisionLabel} ${row.sectionNumber} — ${row.sectionTitle}`,
    })),
    ...documents.map((row) => ({
      detail: `${row.type}${row.referenceNumber ? ` · ${row.referenceNumber}` : ""}`,
      id: row.id,
      kind: "DOCUMENT" as const,
      label: row.title,
    })),
  ];
}

/**
 * A provision can be cited by the question itself, an answer, or a reply.
 * Resolve all three ownership paths first and de-duplicate IDs in application
 * code so the reader sidebar and Community filter never repeat a discussion.
 */
async function communityQuestionIdsForSection(sectionId: string) {
  const db = getDatabase();
  const [questionCitations, answerCitations, replyCitations] = await Promise.all([
    db
      .select({ questionId: communityQuestions.id })
      .from(communityCitations)
      .innerJoin(communityQuestions, eq(communityCitations.questionId, communityQuestions.id))
      .where(and(eq(communityCitations.sectionId, sectionId), eq(communityQuestions.status, "PUBLISHED"))),
    db
      .select({ questionId: communityQuestions.id })
      .from(communityCitations)
      .innerJoin(communityAnswers, eq(communityCitations.answerId, communityAnswers.id))
      .innerJoin(communityQuestions, eq(communityAnswers.questionId, communityQuestions.id))
      .where(and(eq(communityCitations.sectionId, sectionId), eq(communityAnswers.status, "PUBLISHED"), eq(communityQuestions.status, "PUBLISHED"))),
    db
      .select({ questionId: communityQuestions.id })
      .from(communityCitations)
      .innerJoin(communityReplies, eq(communityCitations.replyId, communityReplies.id))
      .innerJoin(communityAnswers, eq(communityReplies.answerId, communityAnswers.id))
      .innerJoin(communityQuestions, eq(communityAnswers.questionId, communityQuestions.id))
      .where(and(eq(communityCitations.sectionId, sectionId), eq(communityReplies.status, "PUBLISHED"), eq(communityAnswers.status, "PUBLISHED"), eq(communityQuestions.status, "PUBLISHED"))),
  ]);
  return [...new Set([...questionCitations, ...answerCitations, ...replyCitations].map((row) => row.questionId))];
}

export async function listCommunityQuestions(input: {
  categorySlug?: string;
  query?: string;
  sectionId?: string;
  sort?: "active" | "recent" | "unanswered";
}) {
  const query = input.query?.trim().slice(0, 160) ?? "";
  const conditions = [eq(communityQuestions.status, "PUBLISHED")];
  if (input.sectionId) {
    const questionIds = await communityQuestionIdsForSection(input.sectionId);
    if (!questionIds.length) return [];
    conditions.push(inArray(communityQuestions.id, questionIds));
  }
  if (input.categorySlug) conditions.push(eq(communityCategories.slug, input.categorySlug));
  if (query) {
    const pattern = `%${query.replace(/[\\%_]/g, "\\$&")}%`;
    conditions.push(or(like(communityQuestions.title, pattern), like(communityQuestions.bodyText, pattern))!);
  }
  if (input.sort === "unanswered") conditions.push(eq(communityQuestions.answerCount, 0));
  const order = input.sort === "recent"
    ? [desc(communityQuestions.createdAt)]
    : [desc(communityQuestions.lastActivityAt), desc(communityQuestions.createdAt)];
  const rows = await getDatabase()
    .select(questionCardSelect)
    .from(communityQuestions)
    .leftJoin(communityCategories, eq(communityQuestions.categoryId, communityCategories.id))
    .innerJoin(users, eq(communityQuestions.authorId, users.id))
    .where(and(...conditions))
    .orderBy(...order)
    .limit(40);
  const citations = await withCitationNavigation(
    await citationsFor({ questionIds: rows.map((row) => row.id) }),
  );
  const { byQuestion } = citationsByOwner(citations);
  const rowsWithTotals = await withQuestionLikeCounts(
    await withTotalResponseCounts(await withLatestDiscussionActivity(rows)),
  );
  return rowsWithTotals.map((row) => ({
    ...row,
    title: withoutCommunityCitationMarkers(row.title),
    citations: byQuestion.get(row.id) ?? [],
  }));
}

export async function getCommunityQuestion(reference: string, viewerId?: string) {
  const db = getDatabase();
  const [question] = await db
    .select({
      ...questionCardSelect,
      bodyJson: communityQuestions.bodyJson,
      bodyText: communityQuestions.bodyText,
      categoryDescription: communityCategories.description,
      categoryId: communityQuestions.categoryId,
      authorProfession: communityProfiles.profession,
      authorVerified: communityProfiles.isVerifiedProfessional,
    })
    .from(communityQuestions)
    .leftJoin(communityCategories, eq(communityQuestions.categoryId, communityCategories.id))
    .innerJoin(users, eq(communityQuestions.authorId, users.id))
    .leftJoin(communityProfiles, eq(communityProfiles.userId, users.id))
    .where(
      and(
        eq(communityQuestions.status, "PUBLISHED"),
        or(eq(communityQuestions.id, reference), eq(communityQuestions.slug, reference)),
      ),
    )
    .limit(1);
  if (!question) return null;

  const answerRows = await db
    .select({
      id: communityAnswers.id,
      authorId: users.id,
      authorImage: users.image,
      authorName: users.name,
      authorProfession: communityProfiles.profession,
      authorVerified: communityProfiles.isVerifiedProfessional,
      bodyJson: communityAnswers.bodyJson,
      bodyText: communityAnswers.bodyText,
      createdAt: communityAnswers.createdAt,
      helpfulCount: communityAnswers.helpfulCount,
      updatedAt: communityAnswers.updatedAt,
    })
    .from(communityAnswers)
    .innerJoin(users, eq(communityAnswers.authorId, users.id))
    .leftJoin(communityProfiles, eq(communityProfiles.userId, users.id))
    .where(
      and(
        eq(communityAnswers.questionId, question.id),
        eq(communityAnswers.status, "PUBLISHED"),
      ),
    )
    .orderBy(desc(communityAnswers.helpfulCount), asc(communityAnswers.createdAt));
  const answerIds = answerRows.map((answer) => answer.id);
  const replies = answerIds.length
    ? await db
        .select({
          id: communityReplies.id,
          answerId: communityReplies.answerId,
          authorId: users.id,
          authorImage: users.image,
          authorName: users.name,
          bodyJson: communityReplies.bodyJson,
          bodyText: communityReplies.bodyText,
          createdAt: communityReplies.createdAt,
          replyToUserId: communityReplies.replyToUserId,
          updatedAt: communityReplies.updatedAt,
        })
        .from(communityReplies)
        .innerJoin(users, eq(communityReplies.authorId, users.id))
        .where(
          and(
            inArray(communityReplies.answerId, answerIds),
            eq(communityReplies.status, "PUBLISHED"),
          ),
        )
        .orderBy(asc(communityReplies.createdAt))
    : [];
  const [citationRows, tags, expertise, followed, liked, answerVotes, replyVotes, answerScores, replyScores, comments, questionLikeCount] = await Promise.all([
    citationsFor({ questionIds: [question.id], answerIds, replyIds: replies.map((reply) => reply.id) }),
    db
      .select({ id: communityTags.id, name: communityTags.name, slug: communityTags.slug })
      .from(communityQuestionTags)
      .innerJoin(communityTags, eq(communityQuestionTags.tagId, communityTags.id))
      .where(eq(communityQuestionTags.questionId, question.id)),
    expertiseByUser([
      question.authorId,
      ...answerRows.map((answer) => answer.authorId),
      ...replies.map((reply) => reply.authorId),
    ]),
    viewerId
      ? db
          .select({ id: communityQuestionFollows.questionId })
          .from(communityQuestionFollows)
          .where(
            and(
              eq(communityQuestionFollows.questionId, question.id),
              eq(communityQuestionFollows.userId, viewerId),
            ),
          )
          .limit(1)
      : Promise.resolve([]),
    viewerId
      ? db
          .select({ id: communityQuestionLikes.questionId })
          .from(communityQuestionLikes)
          .where(and(eq(communityQuestionLikes.questionId, question.id), eq(communityQuestionLikes.userId, viewerId)))
          .limit(1)
      : Promise.resolve([]),
    viewerId && answerIds.length
      ? db
          .select({ answerId: communityAnswerHelpfulVotes.answerId, value: communityAnswerHelpfulVotes.value })
          .from(communityAnswerHelpfulVotes)
          .where(
            and(
              inArray(communityAnswerHelpfulVotes.answerId, answerIds),
              eq(communityAnswerHelpfulVotes.userId, viewerId),
            ),
          )
      : Promise.resolve([]),
    viewerId && replies.length
      ? db
          .select({ replyId: communityReplyVotes.replyId, value: communityReplyVotes.value })
          .from(communityReplyVotes)
          .where(and(inArray(communityReplyVotes.replyId, replies.map((reply) => reply.id)), eq(communityReplyVotes.userId, viewerId)))
      : Promise.resolve([]),
    answerIds.length
      ? db
          .select({ answerId: communityAnswerHelpfulVotes.answerId, total: sql<number>`COALESCE(SUM(${communityAnswerHelpfulVotes.value}), 0)` })
          .from(communityAnswerHelpfulVotes)
          .where(inArray(communityAnswerHelpfulVotes.answerId, answerIds))
          .groupBy(communityAnswerHelpfulVotes.answerId)
      : Promise.resolve([]),
    replies.length
      ? db
          .select({ replyId: communityReplyVotes.replyId, total: sql<number>`COALESCE(SUM(${communityReplyVotes.value}), 0)` })
          .from(communityReplyVotes)
          .where(inArray(communityReplyVotes.replyId, replies.map((reply) => reply.id)))
          .groupBy(communityReplyVotes.replyId)
      : Promise.resolve([]),
    db
      .select({
        id: communityComments.id,
        answerId: communityComments.answerId,
        questionId: communityComments.questionId,
        authorId: users.id,
        authorImage: users.image,
        authorName: users.name,
        bodyText: communityComments.bodyText,
        createdAt: communityComments.createdAt,
      })
      .from(communityComments)
      .innerJoin(users, eq(communityComments.authorId, users.id))
      .where(and(
        eq(communityComments.status, "PUBLISHED"),
        or(
          eq(communityComments.questionId, question.id),
          ...(answerIds.length ? [inArray(communityComments.answerId, answerIds)] : []),
        ),
      ))
      .orderBy(asc(communityComments.createdAt)),
    db
      .select({ total: count() })
      .from(communityQuestionLikes)
      .where(eq(communityQuestionLikes.questionId, question.id)),
  ]);
  const citations = await withCitationNavigation(citationRows);
  const grouped = citationsByOwner(citations);
  type EnrichedReply = (typeof replies)[number] & {
    citations: (typeof citations)[number][];
    expertise: string[];
    score: number;
    viewerVote: -1 | 0 | 1;
  };
  const replyVotesById = new Map(replyVotes.map((vote) => [vote.replyId, Number(vote.value) as -1 | 1]));
  const replyScoresById = new Map(replyScores.map((vote) => [vote.replyId, Number(vote.total)]));
  const repliesByAnswer = new Map<string, EnrichedReply[]>();
  for (const reply of replies) {
    repliesByAnswer.set(reply.answerId, [...(repliesByAnswer.get(reply.answerId) ?? []), {
      ...reply,
      citations: grouped.byReply.get(reply.id) ?? [],
      expertise: expertise.get(reply.authorId) ?? [],
      score: replyScoresById.get(reply.id) ?? 0,
      viewerVote: replyVotesById.get(reply.id) ?? 0,
    }]);
  }
  const answerVotesById = new Map(answerVotes.map((vote) => [vote.answerId, Number(vote.value) as -1 | 1]));
  const answerScoresById = new Map(answerScores.map((vote) => [vote.answerId, Number(vote.total)]));
  const commentsByAnswer = new Map<string, (typeof comments)>();
  const questionComments = comments.filter((comment) => comment.questionId === question.id);
  for (const comment of comments) {
    if (comment.answerId) commentsByAnswer.set(comment.answerId, [...(commentsByAnswer.get(comment.answerId) ?? []), comment]);
  }
  return {
    ...question,
    title: withoutCommunityCitationMarkers(question.title),
    citations: grouped.byQuestion.get(question.id) ?? [],
    expertise: expertise.get(question.authorId) ?? [],
    followed: Boolean(followed.length),
    likedByViewer: Boolean(liked.length),
    likeCount: Number(questionLikeCount[0]?.total ?? 0),
    comments: questionComments,
    tags,
    answers: answerRows.map((answer) => ({
      ...answer,
      citations: grouped.byAnswer.get(answer.id) ?? [],
      expertise: expertise.get(answer.authorId) ?? [],
      helpfulCount: answerScoresById.get(answer.id) ?? answer.helpfulCount,
      helpfulByViewer: answerVotesById.get(answer.id) === 1,
      viewerVote: answerVotesById.get(answer.id) ?? 0,
      comments: commentsByAnswer.get(answer.id) ?? [],
      replies: repliesByAnswer.get(answer.id) ?? [],
    })),
    responseCount: answerRows.length + replies.length,
  };
}

export async function createCommunityQuestion(input: {
  actorId: string;
  bodyJson: unknown;
  categoryId?: string;
  citationTargetIds?: readonly string[];
  tags?: readonly string[];
  title?: string;
}) {
  let content: ReturnType<typeof parseCommunityContent>;
  try {
    content = parseCommunityContent(input.bodyJson);
  } catch {
    throw new CommunityError("invalid-question-body");
  }
  const requestedTitle = input.title?.trim();
  const title = withoutCommunityCitationMarkers(
    requestedTitle || deriveCommunityQuestionTitle(content.text),
  );
  if (!title || title.length > 300) throw new CommunityError("invalid-question-title");
  await enforceRateLimit(input.actorId, "QUESTION_CREATED", 5);
  const db = getDatabase();
  let categoryId: string | null = null;
  if (input.categoryId) {
    const [category] = await db
      .select({ id: communityCategories.id })
      .from(communityCategories)
      .where(and(eq(communityCategories.id, input.categoryId), eq(communityCategories.isActive, true)))
      .limit(1);
    if (!category) throw new CommunityError("category-not-found");
    categoryId = category.id;
  }
  const id = randomUUID();
  const slug = questionSlug(title);
  await db.insert(communityQuestions).values({
    authorId: input.actorId,
    bodyJson: content.json,
    bodyText: content.text,
    categoryId,
    id,
    lastActivityAt: new Date(),
    slug,
    title,
  });
  await Promise.all([
    insertTags(id, input.tags ?? []),
    insertCitations({ questionId: id }, input.citationTargetIds ?? []),
    recordActivity({ action: "QUESTION_CREATED", actorId: input.actorId, targetId: id, targetType: "QUESTION" }),
  ]);
  return { id, slug };
}

async function assertQuestionOwner(questionId: string, actor: CommunityActor) {
  const [question] = await getDatabase()
    .select({ authorId: communityQuestions.authorId, status: communityQuestions.status })
    .from(communityQuestions)
    .where(eq(communityQuestions.id, questionId))
    .limit(1);
  if (!question) throw new CommunityError("question-not-found");
  if (!isCommunityContentOwner(question.authorId, actor.id)) throw new CommunityError("not-content-owner");
  return question;
}

async function assertAnswerOwner(answerId: string, actor: CommunityActor) {
  const [answer] = await getDatabase()
    .select({ authorId: communityAnswers.authorId, questionId: communityAnswers.questionId, status: communityAnswers.status })
    .from(communityAnswers)
    .where(eq(communityAnswers.id, answerId))
    .limit(1);
  if (!answer) throw new CommunityError("answer-not-found");
  if (!isCommunityContentOwner(answer.authorId, actor.id)) throw new CommunityError("not-content-owner");
  return answer;
}

async function assertReplyOwner(replyId: string, actor: CommunityActor) {
  const [reply] = await getDatabase()
    .select({ authorId: communityReplies.authorId, answerId: communityReplies.answerId, status: communityReplies.status })
    .from(communityReplies)
    .where(eq(communityReplies.id, replyId))
    .limit(1);
  if (!reply) throw new CommunityError("reply-not-found");
  if (!isCommunityContentOwner(reply.authorId, actor.id)) throw new CommunityError("not-content-owner");
  return reply;
}

export async function updateCommunityQuestion(input: {
  actor: CommunityActor;
  bodyJson: unknown;
  categoryId?: string;
  citationTargetIds: readonly string[];
  questionId: string;
  tags: readonly string[];
  title: string;
}) {
  const title = withoutCommunityCitationMarkers(input.title);
  if (title.length < 12 || title.length > 300) throw new CommunityError("invalid-question-title");
  const content = parseCommunityContent(input.bodyJson);
  await assertQuestionOwner(input.questionId, input.actor);
  const db = getDatabase();
  let categoryId: string | null = null;
  if (input.categoryId) {
    const [category] = await db
      .select({ id: communityCategories.id })
      .from(communityCategories)
      .where(and(eq(communityCategories.id, input.categoryId), eq(communityCategories.isActive, true)))
      .limit(1);
    if (!category) throw new CommunityError("category-not-found");
    categoryId = category.id;
  }
  await db
    .update(communityQuestions)
    .set({ bodyJson: content.json, bodyText: content.text, categoryId, title, updatedAt: new Date() })
    .where(eq(communityQuestions.id, input.questionId));
  await db.delete(communityQuestionTags).where(eq(communityQuestionTags.questionId, input.questionId));
  await Promise.all([
    insertTags(input.questionId, input.tags),
    replaceCitations({ questionId: input.questionId }, input.citationTargetIds),
    recordActivity({ action: "QUESTION_UPDATED", actorId: input.actor.id, targetId: input.questionId, targetType: "QUESTION" }),
  ]);
}

export async function createCommunityAnswer(input: {
  actorId: string;
  bodyJson: unknown;
  citationTargetIds: readonly string[];
  questionId: string;
}) {
  const content = parseCommunityContent(input.bodyJson);
  await enforceRateLimit(input.actorId, "ANSWER_CREATED", 12);
  const db = getDatabase();
  const [question] = await db
    .select({ id: communityQuestions.id })
    .from(communityQuestions)
    .where(and(eq(communityQuestions.id, input.questionId), eq(communityQuestions.status, "PUBLISHED")))
    .limit(1);
  if (!question) throw new CommunityError("question-not-found");
  const id = randomUUID();
  await db.insert(communityAnswers).values({
    authorId: input.actorId,
    bodyJson: content.json,
    bodyText: content.text,
    id,
    questionId: question.id,
  });
  await db
    .update(communityQuestions)
    .set({ answerCount: sql`${communityQuestions.answerCount} + 1`, lastActivityAt: new Date(), updatedAt: new Date() })
    .where(eq(communityQuestions.id, question.id));
  await Promise.all([
    insertCitations({ answerId: id }, input.citationTargetIds),
    recordActivity({ action: "ANSWER_CREATED", actorId: input.actorId, targetId: id, targetType: "ANSWER" }),
  ]);
  return id;
}

export async function updateCommunityAnswer(input: {
  actor: CommunityActor;
  answerId: string;
  bodyJson: unknown;
  citationTargetIds: readonly string[];
}) {
  const content = parseCommunityContent(input.bodyJson);
  await assertAnswerOwner(input.answerId, input.actor);
  const db = getDatabase();
  await db
    .update(communityAnswers)
    .set({ bodyJson: content.json, bodyText: content.text, updatedAt: new Date() })
    .where(eq(communityAnswers.id, input.answerId));
  await Promise.all([
    replaceCitations({ answerId: input.answerId }, input.citationTargetIds),
    recordActivity({ action: "ANSWER_UPDATED", actorId: input.actor.id, targetId: input.answerId, targetType: "ANSWER" }),
  ]);
}

export async function createCommunityReply(input: {
  actorId: string;
  answerId: string;
  bodyJson: unknown;
  citationTargetIds: readonly string[];
  replyToUserId?: string;
}) {
  const content = parseCommunityContent(input.bodyJson);
  await enforceRateLimit(input.actorId, "REPLY_CREATED", 20);
  const db = getDatabase();
  const [answer] = await db
    .select({ authorId: communityAnswers.authorId, questionId: communityAnswers.questionId })
    .from(communityAnswers)
    .innerJoin(communityQuestions, eq(communityAnswers.questionId, communityQuestions.id))
    .where(
      and(
        eq(communityAnswers.id, input.answerId),
        eq(communityAnswers.status, "PUBLISHED"),
        eq(communityQuestions.status, "PUBLISHED"),
      ),
    )
    .limit(1);
  if (!answer) throw new CommunityError("answer-not-found");
  const id = randomUUID();
  await db.insert(communityReplies).values({
    answerId: input.answerId,
    authorId: input.actorId,
    bodyJson: content.json,
    bodyText: content.text,
    id,
    replyToUserId: input.replyToUserId || null,
  });
  await db
    .update(communityQuestions)
    .set({ lastActivityAt: new Date(), updatedAt: new Date() })
    .where(eq(communityQuestions.id, answer.questionId));
  await Promise.all([
    insertCitations({ replyId: id }, input.citationTargetIds),
    recordActivity({ action: "REPLY_CREATED", actorId: input.actorId, targetId: id, targetType: "REPLY" }),
  ]);
  return id;
}

export async function updateCommunityReply(input: {
  actor: CommunityActor;
  bodyJson: unknown;
  citationTargetIds: readonly string[];
  replyId: string;
}) {
  const content = parseCommunityContent(input.bodyJson);
  await assertReplyOwner(input.replyId, input.actor);
  const db = getDatabase();
  await db
    .update(communityReplies)
    .set({ bodyJson: content.json, bodyText: content.text, updatedAt: new Date() })
    .where(eq(communityReplies.id, input.replyId));
  await Promise.all([
    replaceCitations({ replyId: input.replyId }, input.citationTargetIds),
    recordActivity({ action: "REPLY_UPDATED", actorId: input.actor.id, targetId: input.replyId, targetType: "REPLY" }),
  ]);
}

export async function removeCommunityContent(input: {
  actor: CommunityActor;
  targetId: string;
  targetType: CommunityTargetType;
}) {
  const db = getDatabase();
  if (input.targetType === "QUESTION") {
    await assertQuestionOwner(input.targetId, input.actor);
    await db.update(communityQuestions).set({ status: "REMOVED", updatedAt: new Date() }).where(eq(communityQuestions.id, input.targetId));
  } else if (input.targetType === "ANSWER") {
    const answer = await assertAnswerOwner(input.targetId, input.actor);
    await db.update(communityAnswers).set({ status: "REMOVED", updatedAt: new Date() }).where(eq(communityAnswers.id, input.targetId));
    if (isVisibleStatus(answer.status)) {
      await db.update(communityQuestions).set({ answerCount: sql`GREATEST(${communityQuestions.answerCount} - 1, 0)`, lastActivityAt: new Date() }).where(eq(communityQuestions.id, answer.questionId));
    }
  } else {
    await assertReplyOwner(input.targetId, input.actor);
    await db.update(communityReplies).set({ status: "REMOVED", updatedAt: new Date() }).where(eq(communityReplies.id, input.targetId));
  }
  await recordActivity({ action: "CONTENT_REMOVED", actorId: input.actor.id, targetId: input.targetId, targetType: input.targetType });
}

async function getCommunityContentTarget(targetType: CommunityTargetType, targetId: string) {
  if (targetType === "QUESTION") {
    const [question] = await getDatabase()
      .select({ authorId: communityQuestions.authorId, status: communityQuestions.status })
      .from(communityQuestions)
      .where(eq(communityQuestions.id, targetId))
      .limit(1);
    if (!question) throw new CommunityError("question-not-found");
    return { ...question, targetType: "QUESTION" as const };
  }
  if (targetType === "ANSWER") {
    const [answer] = await getDatabase()
      .select({
        authorId: communityAnswers.authorId,
        questionId: communityAnswers.questionId,
        status: communityAnswers.status,
      })
      .from(communityAnswers)
      .where(eq(communityAnswers.id, targetId))
      .limit(1);
    if (!answer) throw new CommunityError("answer-not-found");
    return { ...answer, targetType: "ANSWER" as const };
  }
  const [reply] = await getDatabase()
    .select({ authorId: communityReplies.authorId, status: communityReplies.status })
    .from(communityReplies)
    .where(eq(communityReplies.id, targetId))
    .limit(1);
  if (!reply) throw new CommunityError("reply-not-found");
  return { ...reply, targetType: "REPLY" as const };
}

export async function toggleAnswerHelpful(actorId: string, answerId: string) {
  const db = getDatabase();
  const [answer] = await db
    .select({ authorId: communityAnswers.authorId, status: communityAnswers.status })
    .from(communityAnswers)
    .where(eq(communityAnswers.id, answerId))
    .limit(1);
  if (!answer || answer.status !== "PUBLISHED") throw new CommunityError("answer-not-found");
  if (answer.authorId === actorId) throw new CommunityError("self-helpful-vote");
  const [existing] = await db
    .select({ answerId: communityAnswerHelpfulVotes.answerId })
    .from(communityAnswerHelpfulVotes)
    .where(and(eq(communityAnswerHelpfulVotes.answerId, answerId), eq(communityAnswerHelpfulVotes.userId, actorId)))
    .limit(1);
  if (existing) {
    await db.delete(communityAnswerHelpfulVotes).where(and(eq(communityAnswerHelpfulVotes.answerId, answerId), eq(communityAnswerHelpfulVotes.userId, actorId)));
    await db.update(communityAnswers).set({ helpfulCount: sql`GREATEST(${communityAnswers.helpfulCount} - 1, 0)` }).where(eq(communityAnswers.id, answerId));
  } else {
    await db.insert(communityAnswerHelpfulVotes).values({ answerId, userId: actorId });
    await db.update(communityAnswers).set({ helpfulCount: sql`${communityAnswers.helpfulCount} + 1` }).where(eq(communityAnswers.id, answerId));
  }
  await recordActivity({ action: existing ? "HELPFUL_REMOVED" : "HELPFUL_ADDED", actorId, targetId: answerId, targetType: "ANSWER" });
  const [updated] = await db.select({ helpfulCount: communityAnswers.helpfulCount }).from(communityAnswers).where(eq(communityAnswers.id, answerId)).limit(1);
  return { helpful: !existing, helpfulCount: updated?.helpfulCount ?? 0 };
}

export async function toggleQuestionFollow(actorId: string, questionId: string) {
  const db = getDatabase();
  const [question] = await db.select({ id: communityQuestions.id }).from(communityQuestions).where(and(eq(communityQuestions.id, questionId), eq(communityQuestions.status, "PUBLISHED"))).limit(1);
  if (!question) throw new CommunityError("question-not-found");
  const [existing] = await db.select({ questionId: communityQuestionFollows.questionId }).from(communityQuestionFollows).where(and(eq(communityQuestionFollows.questionId, questionId), eq(communityQuestionFollows.userId, actorId))).limit(1);
  if (existing) {
    await db.delete(communityQuestionFollows).where(and(eq(communityQuestionFollows.questionId, questionId), eq(communityQuestionFollows.userId, actorId)));
  } else {
    await db.insert(communityQuestionFollows).values({ questionId, userId: actorId });
  }
  await recordActivity({ action: existing ? "QUESTION_UNFOLLOWED" : "QUESTION_FOLLOWED", actorId, targetId: questionId, targetType: "QUESTION" });
  return !existing;
}

export async function toggleQuestionLike(actorId: string, questionId: string) {
  const db = getDatabase();
  const [question] = await db.select({ id: communityQuestions.id }).from(communityQuestions).where(and(eq(communityQuestions.id, questionId), eq(communityQuestions.status, "PUBLISHED"))).limit(1);
  if (!question) throw new CommunityError("question-not-found");
  const [existing] = await db.select({ questionId: communityQuestionLikes.questionId }).from(communityQuestionLikes).where(and(eq(communityQuestionLikes.questionId, questionId), eq(communityQuestionLikes.userId, actorId))).limit(1);
  if (existing) await db.delete(communityQuestionLikes).where(and(eq(communityQuestionLikes.questionId, questionId), eq(communityQuestionLikes.userId, actorId)));
  else await db.insert(communityQuestionLikes).values({ questionId, userId: actorId });
  const [total] = await db.select({ total: count() }).from(communityQuestionLikes).where(eq(communityQuestionLikes.questionId, questionId));
  return { liked: !existing, likeCount: Number(total?.total ?? 0) };
}

export async function recordCommunityQuestionView(questionId: string, viewerKey: string) {
  const db = getDatabase();
  const cutoff = new Date(Date.now() - 30 * 60 * 1000);
  const [existing] = await db.select({ lastViewedAt: communityQuestionViews.lastViewedAt }).from(communityQuestionViews).where(and(eq(communityQuestionViews.questionId, questionId), eq(communityQuestionViews.viewerKey, viewerKey))).limit(1);
  if (existing && existing.lastViewedAt >= cutoff) return false;
  if (existing) await db.update(communityQuestionViews).set({ lastViewedAt: new Date() }).where(and(eq(communityQuestionViews.questionId, questionId), eq(communityQuestionViews.viewerKey, viewerKey)));
  else await db.insert(communityQuestionViews).values({ questionId, viewerKey, lastViewedAt: new Date() });
  await db.update(communityQuestions).set({ viewCount: sql`${communityQuestions.viewCount} + 1` }).where(and(eq(communityQuestions.id, questionId), eq(communityQuestions.status, "PUBLISHED")));
  return true;
}

export async function createCommunityComment(input: { actorId: string; answerId?: string; body: string; questionId?: string }) {
  const bodyText = input.body.trim().replace(/\s+/g, " ");
  if (!bodyText || bodyText.length > 2_000) throw new CommunityError("invalid-comment");
  if (Boolean(input.questionId) === Boolean(input.answerId)) throw new CommunityError("comment-target-not-found");
  const db = getDatabase();
  let questionId = input.questionId;
  if (input.questionId) {
    const [question] = await db.select({ id: communityQuestions.id }).from(communityQuestions).where(and(eq(communityQuestions.id, input.questionId), eq(communityQuestions.status, "PUBLISHED"))).limit(1);
    if (!question) throw new CommunityError("question-not-found");
  }
  if (input.answerId) {
    const [answer] = await db
      .select({ id: communityAnswers.id, questionId: communityAnswers.questionId })
      .from(communityAnswers)
      .innerJoin(communityQuestions, eq(communityAnswers.questionId, communityQuestions.id))
      .where(and(eq(communityAnswers.id, input.answerId), eq(communityAnswers.status, "PUBLISHED"), eq(communityQuestions.status, "PUBLISHED")))
      .limit(1);
    if (!answer) throw new CommunityError("answer-not-found");
    questionId = answer.questionId;
  }
  const id = randomUUID();
  await db.insert(communityComments).values({ id, answerId: input.answerId ?? null, authorId: input.actorId, bodyText, questionId: input.questionId ?? null });
  if (questionId) {
    await db.update(communityQuestions).set({ lastActivityAt: new Date(), updatedAt: new Date() }).where(eq(communityQuestions.id, questionId));
  }
  await recordActivity({ action: "COMMENT_CREATED", actorId: input.actorId, targetId: id, targetType: "COMMENT" });
  return id;
}

export async function voteCommunityResponse(input: { actorId: string; targetId: string; targetType: "ANSWER" | "REPLY"; value: -1 | 1 }) {
  const db = getDatabase();
  if (input.targetType === "ANSWER") {
    const [answer] = await db.select({ authorId: communityAnswers.authorId, status: communityAnswers.status }).from(communityAnswers).where(eq(communityAnswers.id, input.targetId)).limit(1);
    if (!answer || answer.status !== "PUBLISHED") throw new CommunityError("response-not-found");
    if (answer.authorId === input.actorId) throw new CommunityError("self-vote");
    const [existing] = await db.select({ value: communityAnswerHelpfulVotes.value }).from(communityAnswerHelpfulVotes).where(and(eq(communityAnswerHelpfulVotes.answerId, input.targetId), eq(communityAnswerHelpfulVotes.userId, input.actorId))).limit(1);
    if (existing?.value === input.value) await db.delete(communityAnswerHelpfulVotes).where(and(eq(communityAnswerHelpfulVotes.answerId, input.targetId), eq(communityAnswerHelpfulVotes.userId, input.actorId)));
    else if (existing) await db.update(communityAnswerHelpfulVotes).set({ value: input.value }).where(and(eq(communityAnswerHelpfulVotes.answerId, input.targetId), eq(communityAnswerHelpfulVotes.userId, input.actorId)));
    else await db.insert(communityAnswerHelpfulVotes).values({ answerId: input.targetId, userId: input.actorId, value: input.value });
    const [score] = await db.select({ total: sql<number>`COALESCE(SUM(${communityAnswerHelpfulVotes.value}), 0)` }).from(communityAnswerHelpfulVotes).where(eq(communityAnswerHelpfulVotes.answerId, input.targetId));
    const total = Number(score?.total ?? 0);
    await db.update(communityAnswers).set({ helpfulCount: total }).where(eq(communityAnswers.id, input.targetId));
    await recordActivity({ action: "RESPONSE_VOTED", actorId: input.actorId, targetId: input.targetId, targetType: "ANSWER" });
    return { score: total, value: existing?.value === input.value ? 0 : input.value };
  }
  const [reply] = await db.select({ authorId: communityReplies.authorId, status: communityReplies.status }).from(communityReplies).where(eq(communityReplies.id, input.targetId)).limit(1);
  if (!reply || reply.status !== "PUBLISHED") throw new CommunityError("response-not-found");
  if (reply.authorId === input.actorId) throw new CommunityError("self-vote");
  const [existing] = await db.select({ value: communityReplyVotes.value }).from(communityReplyVotes).where(and(eq(communityReplyVotes.replyId, input.targetId), eq(communityReplyVotes.userId, input.actorId))).limit(1);
  if (existing?.value === input.value) await db.delete(communityReplyVotes).where(and(eq(communityReplyVotes.replyId, input.targetId), eq(communityReplyVotes.userId, input.actorId)));
  else if (existing) await db.update(communityReplyVotes).set({ value: input.value, updatedAt: new Date() }).where(and(eq(communityReplyVotes.replyId, input.targetId), eq(communityReplyVotes.userId, input.actorId)));
  else await db.insert(communityReplyVotes).values({ replyId: input.targetId, userId: input.actorId, value: input.value });
  const [score] = await db.select({ total: sql<number>`COALESCE(SUM(${communityReplyVotes.value}), 0)` }).from(communityReplyVotes).where(eq(communityReplyVotes.replyId, input.targetId));
  const total = Number(score?.total ?? 0);
  await recordActivity({ action: "RESPONSE_VOTED", actorId: input.actorId, targetId: input.targetId, targetType: "REPLY" });
  return { score: total, value: existing?.value === input.value ? 0 : input.value };
}

export async function createCommunityReport(input: {
  actorId: string;
  details?: string;
  reason: string;
  targetId: string;
  targetType: CommunityTargetType;
}) {
  const validReasons = new Set(["SPAM", "HARASSMENT", "INAPPROPRIATE", "CONFIDENTIAL", "OFF_TOPIC", "OTHER"]);
  if (!validReasons.has(input.reason)) throw new CommunityError("invalid-report-reason");
  const target = await getCommunityContentTarget(input.targetType, input.targetId);
  if (!isVisibleStatus(target.status)) throw new CommunityError("content-not-available");
  try {
    await getDatabase().insert(communityReports).values({
      details: input.details?.trim().slice(0, 2000) || null,
      id: randomUUID(),
      reason: input.reason,
      reporterId: input.actorId,
      targetId: input.targetId,
      targetType: input.targetType,
    });
  } catch {
    throw new CommunityError("already-reported");
  }
  await recordActivity({ action: "CONTENT_REPORTED", actorId: input.actorId, targetId: input.targetId, targetType: input.targetType });
}

export async function listCommunityReports() {
  return getDatabase()
    .select({
      id: communityReports.id,
      targetId: communityReports.targetId,
      targetType: communityReports.targetType,
      reason: communityReports.reason,
      details: communityReports.details,
      status: communityReports.status,
      createdAt: communityReports.createdAt,
      reporterName: users.name,
    })
    .from(communityReports)
    .innerJoin(users, eq(communityReports.reporterId, users.id))
    .where(eq(communityReports.status, "OPEN"))
    .orderBy(asc(communityReports.createdAt));
}

export async function moderateCommunityContent(input: {
  action: "HIDE" | "RESTORE" | "REMOVE";
  moderatorId: string;
  reason: string;
  reportId?: string;
  targetId: string;
  targetType: CommunityTargetType;
}) {
  const reason = input.reason.trim();
  if (reason.length < 3 || reason.length > 2000) throw new CommunityError("invalid-moderation-reason");
  const status = input.action === "HIDE" ? "HIDDEN" : input.action === "REMOVE" ? "REMOVED" : "PUBLISHED";
  const db = getDatabase();
  const target = await getCommunityContentTarget(input.targetType, input.targetId);
  if (input.reportId) {
    const [report] = await db
      .select({ targetId: communityReports.targetId, targetType: communityReports.targetType })
      .from(communityReports)
      .where(eq(communityReports.id, input.reportId))
      .limit(1);
    if (!report || report.targetId !== input.targetId || report.targetType !== input.targetType) {
      throw new CommunityError("report-target-mismatch");
    }
  }
  if (input.targetType === "QUESTION") {
    await db.update(communityQuestions).set({ status, updatedAt: new Date() }).where(eq(communityQuestions.id, input.targetId));
  } else if (input.targetType === "ANSWER") {
    await db.update(communityAnswers).set({ status, updatedAt: new Date() }).where(eq(communityAnswers.id, input.targetId));
  } else {
    await db.update(communityReplies).set({ status, updatedAt: new Date() }).where(eq(communityReplies.id, input.targetId));
  }
  if (target.targetType === "ANSWER" && target.status !== status) {
    const delta = isVisibleStatus(status) ? 1 : -1;
    await db
      .update(communityQuestions)
      .set({
        answerCount: sql`GREATEST(${communityQuestions.answerCount} + ${delta}, 0)`,
        lastActivityAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(communityQuestions.id, target.questionId));
  }
  await db.insert(communityModerationActions).values({
    action: input.action,
    id: randomUUID(),
    moderatorId: input.moderatorId,
    reason,
    reportId: input.reportId || null,
    targetId: input.targetId,
    targetType: input.targetType,
  });
  if (input.reportId) {
    await db.update(communityReports).set({ resolvedAt: new Date(), resolvedBy: input.moderatorId, status: "RESOLVED", updatedAt: new Date() }).where(eq(communityReports.id, input.reportId));
  }
  await recordActivity({ action: `MODERATION_${input.action}`, actorId: input.moderatorId, targetId: input.targetId, targetType: input.targetType, metadata: { reason } });
}

export async function listPublishedReferenceDocuments() {
  return getDatabase()
    .select()
    .from(referenceDocuments)
    .where(eq(referenceDocuments.status, "PUBLISHED"))
    .orderBy(desc(referenceDocuments.issueDate), asc(referenceDocuments.title));
}

export async function listReferenceDocumentsForAdmin() {
  return getDatabase()
    .select()
    .from(referenceDocuments)
    .orderBy(desc(referenceDocuments.updatedAt));
}

export async function saveReferenceDocument(input: {
  actorId: string;
  description?: string;
  documentType: string;
  effectiveDate?: Date | null;
  id?: string;
  issueDate?: Date | null;
  issuingAuthority: string;
  officialUrl?: string;
  referenceNumber?: string;
  status: "DRAFT" | "PUBLISHED";
  title: string;
}) {
  const title = input.title.trim();
  if (title.length < 3 || title.length > 500) throw new CommunityError("invalid-reference-title");
  if (!input.documentType.trim() || !input.issuingAuthority.trim()) throw new CommunityError("invalid-reference-document");
  const db = getDatabase();
  const publishedAt = input.status === "PUBLISHED" ? new Date() : null;
  if (input.id) {
    await db.update(referenceDocuments).set({
      description: input.description?.trim() || null,
      documentType: input.documentType.trim(),
      effectiveDate: input.effectiveDate ?? null,
      issueDate: input.issueDate ?? null,
      issuingAuthority: input.issuingAuthority.trim(),
      officialUrl: input.officialUrl?.trim() || null,
      publishedAt,
      referenceNumber: input.referenceNumber?.trim() || null,
      status: input.status,
      title,
      updatedAt: new Date(),
      updatedBy: input.actorId,
    }).where(eq(referenceDocuments.id, input.id));
    return input.id;
  }
  const id = randomUUID();
  await db.insert(referenceDocuments).values({
    createdBy: input.actorId,
    description: input.description?.trim() || null,
    documentType: input.documentType.trim(),
    effectiveDate: input.effectiveDate ?? null,
    id,
    issueDate: input.issueDate ?? null,
    issuingAuthority: input.issuingAuthority.trim(),
    officialUrl: input.officialUrl?.trim() || null,
    publishedAt,
    referenceNumber: input.referenceNumber?.trim() || null,
    slug: `${createUrlSlug(title) || "reference"}-${id.slice(0, 8)}`,
    status: input.status,
    title,
    updatedBy: input.actorId,
  });
  return id;
}

export async function getCommunityProfile(userId: string) {
  const db = getDatabase();
  const [profile] = await db
    .select({
      id: users.id,
      name: users.name,
      profession: communityProfiles.profession,
      publicBio: communityProfiles.publicBio,
      verified: communityProfiles.isVerifiedProfessional,
    })
    .from(users)
    .leftJoin(communityProfiles, eq(communityProfiles.userId, users.id))
    .where(eq(users.id, userId))
    .limit(1);
  if (!profile) return null;
  const [[answers], [helpful], expertise] = await Promise.all([
    db.select({ total: count() }).from(communityAnswers).where(and(eq(communityAnswers.authorId, userId), eq(communityAnswers.status, "PUBLISHED"))),
    db.select({ total: sql<number>`COALESCE(SUM(${communityAnswers.helpfulCount}), 0)` }).from(communityAnswers).where(eq(communityAnswers.authorId, userId)),
    expertiseByUser([userId]),
  ]);
  return { ...profile, answerCount: answers?.total ?? 0, expertise: expertise.get(userId) ?? [], helpfulCount: Number(helpful?.total ?? 0) };
}

export async function updateCommunityProfile(input: {
  actorId: string;
  expertise: readonly string[];
  profession?: string;
  publicBio?: string;
  userId: string;
  verified: boolean;
}) {
  const db = getDatabase();
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.id, input.userId)).limit(1);
  if (!user) throw new CommunityError("user-not-found");
  await db.insert(communityProfiles).values({
    isVerifiedProfessional: input.verified,
    profession: input.profession?.trim().slice(0, 120) || null,
    publicBio: input.publicBio?.trim().slice(0, 2000) || null,
    updatedBy: input.actorId,
    userId: input.userId,
  }).onDuplicateKeyUpdate({ set: {
    isVerifiedProfessional: input.verified,
    profession: input.profession?.trim().slice(0, 120) || null,
    publicBio: input.publicBio?.trim().slice(0, 2000) || null,
    updatedAt: new Date(),
    updatedBy: input.actorId,
  } });
  await db.delete(communityProfileExpertise).where(eq(communityProfileExpertise.userId, input.userId));
  const expertise = [...new Set(input.expertise.map((item) => item.trim()).filter(Boolean))].slice(0, 8);
  if (expertise.length) {
    await db.insert(communityProfileExpertise).values(expertise.map((item) => ({ expertise: item.slice(0, 120), userId: input.userId })));
  }
  await recordActivity({ action: "PROFILE_UPDATED", actorId: input.actorId, targetId: input.userId, targetType: "PROFILE" });
}

export async function getMyCommunityWorkspace(userId: string) {
  const db = getDatabase();
  const [questionCountRows, answerCountRows, followingCountRows, questionRows, answers, followRows] = await Promise.all([
    db
      .select({ total: count(communityQuestions.id) })
      .from(communityQuestions)
      .where(eq(communityQuestions.authorId, userId)),
    db
      .select({ total: count(communityAnswers.id) })
      .from(communityAnswers)
      .where(eq(communityAnswers.authorId, userId)),
    db
      .select({ total: count(communityQuestionFollows.questionId) })
      .from(communityQuestionFollows)
      .innerJoin(
        communityQuestions,
        eq(communityQuestionFollows.questionId, communityQuestions.id),
      )
      .where(
        and(
          eq(communityQuestionFollows.userId, userId),
          eq(communityQuestions.status, "PUBLISHED"),
        ),
      ),
    db
      .select(questionCardSelect)
      .from(communityQuestions)
      .leftJoin(
        communityCategories,
        eq(communityQuestions.categoryId, communityCategories.id),
      )
      .innerJoin(users, eq(communityQuestions.authorId, users.id))
      .where(eq(communityQuestions.authorId, userId))
      .orderBy(desc(communityQuestions.updatedAt)),
    db
      .select({
        bodyText: communityAnswers.bodyText,
        helpfulCount: communityAnswers.helpfulCount,
        id: communityAnswers.id,
        questionId: communityQuestions.id,
        questionSlug: communityQuestions.slug,
        questionTitle: communityQuestions.title,
        updatedAt: communityAnswers.updatedAt,
      })
      .from(communityAnswers)
      .innerJoin(communityQuestions, eq(communityAnswers.questionId, communityQuestions.id))
      .where(eq(communityAnswers.authorId, userId))
      .orderBy(desc(communityAnswers.updatedAt)),
    db
      .select(questionCardSelect)
      .from(communityQuestionFollows)
      .innerJoin(
        communityQuestions,
        eq(communityQuestionFollows.questionId, communityQuestions.id),
      )
      .leftJoin(
        communityCategories,
        eq(communityQuestions.categoryId, communityCategories.id),
      )
      .innerJoin(users, eq(communityQuestions.authorId, users.id))
      .where(
        and(
          eq(communityQuestionFollows.userId, userId),
          eq(communityQuestions.status, "PUBLISHED"),
        ),
      )
      .orderBy(desc(communityQuestions.lastActivityAt)),
  ]);
  const citations = await withCitationNavigation(await citationsFor({
    questionIds: [...questionRows, ...followRows].map((question) => question.id),
  }));
  const { byQuestion } = citationsByOwner(citations);
  const withCitations = async <T extends { answerCount: number; id: string }>(rows: T[]) =>
    (await withTotalResponseCounts(rows)).map((row) => ({ ...row, citations: byQuestion.get(row.id) ?? [] }));

  return {
    answers,
    counts: {
      answers: Number(answerCountRows[0]?.total ?? 0),
      following: Number(followingCountRows[0]?.total ?? 0),
      questions: Number(questionCountRows[0]?.total ?? 0),
    },
    follows: await withCitations(followRows),
    questions: await withCitations(questionRows),
  };
}

/** @deprecated Use getMyCommunityWorkspace for the personal Community view. */
export async function getCommunityWorkspace(userId: string) {
  const [workspace, activity] = await Promise.all([
    getMyCommunityWorkspace(userId),
    getDatabase()
      .select()
      .from(communityActivity)
      .where(eq(communityActivity.actorId, userId))
      .orderBy(desc(communityActivity.createdAt))
      .limit(12),
  ]);
  return { ...workspace, activity };
}

export async function listCommunityProfilesForAdmin() {
  const rows = await getDatabase()
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      profession: communityProfiles.profession,
      publicBio: communityProfiles.publicBio,
      verified: communityProfiles.isVerifiedProfessional,
    })
    .from(users)
    .leftJoin(communityProfiles, eq(communityProfiles.userId, users.id))
    .orderBy(asc(users.name))
    .limit(200);
  const expertise = await expertiseByUser(rows.map((row) => row.id));
  return rows.map((row) => ({ ...row, expertise: expertise.get(row.id) ?? [] }));
}

export async function listCommunityQuestionsForSection(sectionId: string) {
  const questionIds = await communityQuestionIdsForSection(sectionId);
  if (!questionIds.length) return [];
  const rows = await getDatabase()
    .select({
      id: communityQuestions.id,
      slug: communityQuestions.slug,
      title: communityQuestions.title,
      answerCount: communityQuestions.answerCount,
      viewCount: communityQuestions.viewCount,
    })
    .from(communityQuestions)
    .where(and(inArray(communityQuestions.id, questionIds), eq(communityQuestions.status, "PUBLISHED")))
    .orderBy(desc(communityQuestions.lastActivityAt))
    .limit(5);
  return withTotalResponseCounts(rows);
}

export function communityContentFromJson(value: unknown) {
  return parseCommunityContent(value) as { json: CommunityRichNode; text: string };
}
