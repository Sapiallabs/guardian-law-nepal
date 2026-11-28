/**
 * Citations belong in the dedicated legal-sources area, not in a listing
 * title. This also cleans up older titles that were derived from prose such
 * as "What does section 5 mean? [1]".
 */
export function withoutCommunityCitationMarkers(value: string) {
  return value
    .replace(/\s*\[(?:\s*\d+\s*)(?:,\s*\d+\s*)*\]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Questions no longer ask the author to repeat their opening in a separate
 * title field. Keep a useful, stable title for existing URLs and cards by
 * deriving a compact preview from the first meaningful body text instead.
 */
export function deriveCommunityQuestionTitle(bodyText: string) {
  const normalized = withoutCommunityCitationMarkers(bodyText);
  const firstSentence = normalized.match(/^(.{1,180}?(?:[.?!](?=\s|$)|$))/)?.[1]
    ?.trim() || normalized;
  return firstSentence.length > 160
    ? `${firstSentence.slice(0, 157).trimEnd()}…`
    : firstSentence;
}
