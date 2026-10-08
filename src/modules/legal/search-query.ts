const directSectionNumberQuery = /^\d[\dA-Za-z.-]*$/;
const labelledSectionNumberQuery = /^(?:section|provision)\s+(\d[\dA-Za-z.-]*)$/i;
const searchToken = /[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu;

/** Keeps public FULLTEXT and exact-phrase queries within a useful UI-sized bound. */
export const MAXIMUM_SEARCH_QUERY_LENGTH = 320;

export type PublishedLawSearchQuery = {
  exactPhrase: string | null;
  normalized: string;
  sectionNumber: string | null;
  terms: string[];
};

function normalizeWhitespace(value: string) {
  return value.trim().replace(/\s+/g, " ");
}

function unwrapExactPhrase(value: string) {
  if (value.length < 2 || !value.startsWith('"') || !value.endsWith('"')) {
    return null;
  }

  const phrase = normalizeWhitespace(value.slice(1, -1));
  return phrase || null;
}

export function getSectionNumberSearchQuery(query: string): string | null {
  const normalized = normalizeWhitespace(query);
  if (directSectionNumberQuery.test(normalized)) return normalized;
  return labelledSectionNumberQuery.exec(normalized)?.[1] ?? null;
}

export function tokenizePublishedLawSearchQuery(query: string): string[] {
  const seen = new Set<string>();

  return Array.from(query.matchAll(searchToken), (match) => match[0]).filter(
    (term) => {
      const key = term.toLocaleLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    },
  );
}

export function parsePublishedLawSearchQuery(
  query: string,
): PublishedLawSearchQuery | null {
  const raw = normalizeWhitespace(query);
  if (raw.length > MAXIMUM_SEARCH_QUERY_LENGTH) return null;

  const exactPhrase = unwrapExactPhrase(raw);
  const normalized = exactPhrase ?? raw;
  const sectionNumber = exactPhrase
    ? null
    : getSectionNumberSearchQuery(normalized);
  const terms = exactPhrase
    ? [exactPhrase]
    : tokenizePublishedLawSearchQuery(normalized);

  if (!normalized || (!terms.length && !sectionNumber)) return null;
  if (normalized.length < 2 && !sectionNumber) return null;

  return {
    exactPhrase,
    normalized,
    sectionNumber,
    terms,
  };
}

/**
 * Preserve compact legal provision identifiers, including one-character
 * identifiers such as "1", while refusing non-meaningful one-letter text
 * searches.
 */
export function normalizePublishedLawSearchQuery(query: string): string | null {
  return parsePublishedLawSearchQuery(query)?.normalized ?? null;
}

export function isSectionNumberSearchQuery(query: string): boolean {
  return Boolean(getSectionNumberSearchQuery(query));
}
