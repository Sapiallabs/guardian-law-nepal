import "server-only";

import { and, asc, desc, eq, like, or, sql } from "drizzle-orm";

import { getDatabase } from "@/db/client";
import { laws, sectionRevisions, sections } from "@/db/schema";
import {
  isSectionNumberSearchQuery,
  normalizePublishedLawSearchQuery,
} from "./search-query";

const published = eq(sectionRevisions.status, "PUBLISHED");

/**
 * MySQL-backed search boundary for the reader UI. The schema supplies
 * FULLTEXT indexes for Act titles, section titles, and published legal text;
 * displayed section numbers use a direct equality/prefix fallback because
 * FULLTEXT is not reliable for short numeric or alphanumeric identifiers.
 */
export async function searchPublishedLaw(query: string) {
  const term = normalizePublishedLawSearchQuery(query);
  if (!term) return [];

  const textPattern = "%" + term + "%";
  const sectionNumberPattern = isSectionNumberSearchQuery(term)
    ? term + "%"
    : textPattern;
  const lawSearchScore = sql<number>`match(${laws.title}, ${laws.shortTitle}) against (${term} in natural language mode)`;
  const sectionTitleSearchScore = sql<number>`match(${sections.title}) against (${term} in natural language mode)`;
  const contentSearchScore = sql<number>`match(${sectionRevisions.contentText}) against (${term} in natural language mode)`;
  const exactSectionNumber = sql<boolean>`lower(${sections.sectionNumber}) = lower(${term})`;
  const fullTextMatch = sql<boolean>`(${lawSearchScore} > 0 or ${sectionTitleSearchScore} > 0 or ${contentSearchScore} > 0)`;
  const rank = sql<number>`
    case
      when lower(${sections.sectionNumber}) = lower(${term}) then 400
      when lower(${sections.title}) = lower(${term}) then 300
      when lower(${laws.title}) = lower(${term}) then 200
      else 0
    end + ${lawSearchScore} + ${sectionTitleSearchScore} + ${contentSearchScore}
  `;

  const rows = await getDatabase()
    .select({
      lawSlug: laws.slug,
      lawTitle: laws.title,
      instrumentType: laws.instrumentType,
      provisionLabel: laws.provisionLabel,
      sectionId: sections.id,
      sectionNumber: sections.sectionNumber,
      sectionTitle: sections.title,
      contentText: sectionRevisions.contentText,
      rank,
    })
    .from(sections)
    .innerJoin(laws, eq(sections.lawId, laws.id))
    .innerJoin(
      sectionRevisions,
      and(eq(sectionRevisions.id, sections.currentPublishedRevisionId), published),
    )
    .where(
      or(
        exactSectionNumber,
        like(laws.title, textPattern),
        like(laws.shortTitle, textPattern),
        like(sections.sectionNumber, sectionNumberPattern),
        like(sections.title, textPattern),
        fullTextMatch,
      ),
    )
    .orderBy(desc(rank), asc(laws.title))
    .limit(50);

  return rows.map((row) => ({ ...row, snippet: snippet(row.contentText, term) }));
}

function snippet(text: string, term: string) {
  const at = text.toLowerCase().indexOf(term.toLowerCase());
  return at < 0
    ? text.slice(0, 180)
    : (at > 50 ? "…" : "")
      + text.slice(Math.max(0, at - 50), at + term.length + 120)
      + (at + term.length + 120 < text.length ? "…" : "");
}
