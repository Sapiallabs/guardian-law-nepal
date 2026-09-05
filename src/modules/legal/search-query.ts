const sectionNumberQuery = /^\d[\dA-Za-z.-]*$/;

/**
 * Preserve compact legal provision identifiers, including one-character
 * identifiers such as "1", while refusing non-meaningful one-letter text
 * searches.
 */
export function normalizePublishedLawSearchQuery(query: string): string | null {
  const term = query.trim().replace(/\s+/g, " ");
  return term.length >= 2 || sectionNumberQuery.test(term) ? term : null;
}

export function isSectionNumberSearchQuery(query: string): boolean {
  return sectionNumberQuery.test(query);
}
