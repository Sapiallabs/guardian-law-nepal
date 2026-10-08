import "server-only";

import { and, asc, eq, like, or, sql } from "drizzle-orm";

import { getDatabase } from "@/db/client";
import {
  chapters,
  legalFamilies,
  laws,
  sectionRevisions,
  sections,
} from "@/db/schema";

import { createSearchSnippet } from "./search-presentation";
import { parsePublishedLawSearchQuery } from "./search-query";
import { isValidUrlSlug } from "./slugs";

const published = eq(sectionRevisions.status, "PUBLISHED");
const uuidPattern = /^[0-9a-f-]{36}$/i;

export type PublishedLawSearchFilters = {
  familySlug?: string;
  instrumentSlug?: string;
  /** Supports existing internal callers that still scope by an instrument UUID. */
  lawId?: string;
};

type SearchFilterInput = PublishedLawSearchFilters | string | undefined;

function getOptionalSlug(value: string | undefined) {
  if (value === undefined || !value.trim()) return undefined;
  const slug = value.trim().toLowerCase();
  return isValidUrlSlug(slug) ? slug : null;
}

function normalizeSearchFilters(input: SearchFilterInput) {
  const filters = typeof input === "string" ? { lawId: input } : input ?? {};
  const familySlug = getOptionalSlug(filters.familySlug);
  const instrumentSlug = getOptionalSlug(filters.instrumentSlug);
  const lawId = filters.lawId?.trim();

  return {
    familySlug,
    instrumentSlug,
    lawId: lawId && uuidPattern.test(lawId) ? lawId : lawId ? null : undefined,
  };
}

function asLiteralLikePattern(value: string, suffix = "") {
  return `${value.replace(/[\\%_]/g, "\\$&")}${suffix}`;
}

/**
 * Compact metadata only for the client-side filter controls. The query keeps
 * the current-published-revision join so draft-only instruments never become
 * selectable in public search.
 */
export async function listSearchablePublishedLaws() {
  return getDatabase()
    .selectDistinct({
      familySlug: legalFamilies.slug,
      familyTitle: legalFamilies.title,
      instrumentType: laws.instrumentType,
      slug: laws.slug,
      title: laws.title,
    })
    .from(laws)
    .innerJoin(sections, eq(sections.lawId, laws.id))
    .innerJoin(
      sectionRevisions,
      and(eq(sectionRevisions.id, sections.currentPublishedRevisionId), published),
    )
    .leftJoin(legalFamilies, eq(laws.legalFamilyId, legalFamilies.id))
    .orderBy(asc(legalFamilies.title), asc(laws.title), asc(laws.id));
}

/**
 * MariaDB-backed public legal search. Relevance determines matching, while
 * SQL preserves the same family/instrument/chapter/section sequence used for
 * legal reading. The latter must never depend on section-number string order.
 */
export async function searchPublishedLaw(
  query: string,
  filterInput?: SearchFilterInput,
) {
  const parsed = parsePublishedLawSearchQuery(query);
  if (!parsed) return [];

  const filters = normalizeSearchFilters(filterInput);
  if (
    filters.familySlug === null ||
    filters.instrumentSlug === null ||
    filters.lawId === null
  ) {
    return [];
  }

  const textPattern = `%${asLiteralLikePattern(parsed.normalized)}%`;
  const sectionNumberPattern = parsed.sectionNumber
    ? `${asLiteralLikePattern(parsed.sectionNumber)}%`
    : undefined;
  const lawSearchScore = sql<number>`match(${laws.title}, ${laws.shortTitle}) against (${parsed.normalized} in natural language mode)`;
  const sectionTitleSearchScore = sql<number>`match(${sections.title}) against (${parsed.normalized} in natural language mode)`;
  const contentSearchScore = sql<number>`match(${sectionRevisions.contentText}) against (${parsed.normalized} in natural language mode)`;
  const exactSectionNumber = parsed.sectionNumber
    ? sql<boolean>`lower(${sections.sectionNumber}) = lower(${parsed.sectionNumber})`
    : undefined;
  const fullTextMatch = sql<boolean>`(${lawSearchScore} > 0 or ${sectionTitleSearchScore} > 0 or ${contentSearchScore} > 0)`;
  const rank = sql<number>`
    case
      when ${exactSectionNumber ?? sql`false`} then 400
      when lower(${sections.title}) = lower(${parsed.normalized}) then 300
      when lower(${laws.title}) = lower(${parsed.normalized}) then 200
      else 0
    end + ${lawSearchScore} + ${sectionTitleSearchScore} + ${contentSearchScore}
  `;
  const metadataMatch = or(
    like(laws.title, textPattern),
    like(laws.shortTitle, textPattern),
    like(sections.title, textPattern),
  );
  const exactPhraseMatch = or(
    metadataMatch,
    like(sectionRevisions.contentText, textPattern),
  );
  const keywordMatch = or(
    exactSectionNumber,
    sectionNumberPattern
      ? like(sections.sectionNumber, sectionNumberPattern)
      : undefined,
    metadataMatch,
    fullTextMatch,
  );

  const rows = await getDatabase()
    .select({
      contentText: sectionRevisions.contentText,
      instrumentType: laws.instrumentType,
      lawSlug: laws.slug,
      lawTitle: laws.title,
      provisionLabel: laws.provisionLabel,
      rank,
      sectionId: sections.id,
      sectionNumber: sections.sectionNumber,
      sectionSortOrder: sections.sortOrder,
      sectionTitle: sections.title,
    })
    .from(sections)
    .innerJoin(laws, eq(sections.lawId, laws.id))
    .innerJoin(chapters, eq(sections.chapterId, chapters.id))
    .innerJoin(
      sectionRevisions,
      and(eq(sectionRevisions.id, sections.currentPublishedRevisionId), published),
    )
    .leftJoin(legalFamilies, eq(laws.legalFamilyId, legalFamilies.id))
    .where(
      and(
        filters.familySlug
          ? eq(legalFamilies.slug, filters.familySlug)
          : undefined,
        filters.instrumentSlug
          ? eq(laws.slug, filters.instrumentSlug)
          : undefined,
        filters.lawId ? eq(laws.id, filters.lawId) : undefined,
        parsed.exactPhrase ? exactPhraseMatch : keywordMatch,
      ),
    )
    .orderBy(
      asc(legalFamilies.title),
      asc(legalFamilies.id),
      asc(laws.title),
      asc(laws.id),
      asc(chapters.sortOrder),
      asc(chapters.createdAt),
      asc(chapters.id),
      asc(sections.sortOrder),
      asc(sections.createdAt),
      asc(sections.id),
    )
    .limit(50);

  return rows.map((row) => ({
    ...row,
    snippet: createSearchSnippet(row.contentText, parsed.terms),
  }));
}
