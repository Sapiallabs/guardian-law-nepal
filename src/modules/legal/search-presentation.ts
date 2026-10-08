export const DEFAULT_SEARCH_SNIPPET_LENGTH = 240;

export type SearchHighlightFragment = {
  highlighted: boolean;
  text: string;
};

export type SearchTextMatch = {
  end: number;
  start: number;
};

type Grapheme = {
  end: number;
  start: number;
  text: string;
};

const ellipsis = "…";
const wordCharacter = /^[\p{L}\p{M}\p{N}]$/u;
const graphemeExtender = /[\p{M}\u200D\uFE00-\uFE0F\u{1F3FB}-\u{1F3FF}]/u;
const devanagariVirama = "\u094D";
const graphemeSegmenter =
  typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
    : null;

/**
 * Builds a compact plain-text excerpt around the first visible search match.
 * The length limit is measured in grapheme clusters, so excerpts never split
 * surrogate pairs or combining-character sequences.
 */
export function createSearchSnippet(
  text: string,
  terms: readonly string[],
  maxLength = DEFAULT_SEARCH_SNIPPET_LENGTH,
): string {
  if (!text) return "";

  const firstMatch = findSearchTextMatches(text, terms)[0];
  // Title/section-number matches do not necessarily occur in the legal body.
  // Returning no body excerpt is clearer than showing arbitrary opening text.
  if (!firstMatch) return "";

  const graphemes = splitGraphemes(text);
  const limit = normalizeMaxLength(maxLength);
  if (!limit) return "";
  if (graphemes.length <= limit) return text;

  const matchStart = graphemeIndexAtOrAfter(graphemes, firstMatch.start);
  const matchEnd = graphemeEndIndex(graphemes, firstMatch.end);

  if (limit < 3) {
    return truncateAroundMatch(graphemes, matchStart, limit);
  }

  const contentBudget = limit - 2;
  const matchLength = Math.max(1, matchEnd - matchStart);
  const windowLength = Math.min(contentBudget, graphemes.length);
  const start =
    matchLength > windowLength
      ? Math.min(matchStart, graphemes.length - windowLength)
      : Math.max(
          0,
          Math.min(
            matchStart - Math.floor((windowLength - matchLength) / 2),
            graphemes.length - windowLength,
          ),
        );
  const end = start + windowLength;

  return [
    start > 0 ? ellipsis : "",
    graphemes.slice(start, end).map((grapheme) => grapheme.text).join(""),
    end < graphemes.length ? ellipsis : "",
  ].join("");
}

/**
 * Splits plain text into safe, non-overlapping presentation fragments. Terms
 * are literal (never executable regular expressions), matched case
 * insensitively, and longer phrases win when candidates begin at the same
 * position.
 */
export function splitSearchHighlightText(
  text: string,
  terms: readonly string[],
): SearchHighlightFragment[] {
  if (!text) return [];

  const matches = findSearchTextMatches(text, terms);
  if (!matches.length) return [{ text, highlighted: false }];

  const fragments: SearchHighlightFragment[] = [];
  let cursor = 0;

  for (const match of matches) {
    if (match.start > cursor) {
      fragments.push({ text: text.slice(cursor, match.start), highlighted: false });
    }
    fragments.push({ text: text.slice(match.start, match.end), highlighted: true });
    cursor = match.end;
  }

  if (cursor < text.length) {
    fragments.push({ text: text.slice(cursor), highlighted: false });
  }

  return fragments;
}

/**
 * Finds literal, case-insensitive search ranges without injecting markup.
 * Search-result snippets and the reader share this behavior.
 */
export function findSearchTextMatches(
  text: string,
  terms: readonly string[],
): SearchTextMatch[] {
  const searchTerms = normalizeTerms(terms);
  if (!searchTerms.length) return [];

  const expression = new RegExp(
    searchTerms.map(escapeRegularExpression).join("|"),
    "giu",
  );
  const matches: SearchTextMatch[] = [];
  let match = expression.exec(text);

  while (match) {
    if (hasKeywordBoundaries(text, match.index, match[0])) {
      matches.push({ start: match.index, end: match.index + match[0].length });
    }
    match = expression.exec(text);
  }

  return matches;
}

function normalizeTerms(terms: readonly string[]) {
  const uniqueTerms = new Map<string, string>();

  for (const value of terms) {
    const term = value.trim();
    if (!term) continue;
    const normalized = term.toLowerCase();
    if (!uniqueTerms.has(normalized)) uniqueTerms.set(normalized, term);
  }

  return [...uniqueTerms.values()].sort((left, right) => right.length - left.length);
}

function escapeRegularExpression(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function hasKeywordBoundaries(text: string, start: number, match: string) {
  // Exact multi-word phrases are intentionally allowed as literal substrings.
  if (/\s/u.test(match)) return true;

  const end = start + match.length;
  return (
    !isWordCharacter(previousCodePoint(text, start)) &&
    !isWordCharacter(nextCodePoint(text, end))
  );
}

function isWordCharacter(value: string) {
  return Boolean(value) && wordCharacter.test(value);
}

function previousCodePoint(text: string, offset: number) {
  if (!offset) return "";

  const lastCodeUnit = text.charCodeAt(offset - 1);
  return lastCodeUnit >= 0xdc00 && lastCodeUnit <= 0xdfff && offset > 1
    ? text.slice(offset - 2, offset)
    : text.slice(offset - 1, offset);
}

function nextCodePoint(text: string, offset: number) {
  const codePoint = text.codePointAt(offset);
  return codePoint === undefined ? "" : String.fromCodePoint(codePoint);
}

function splitGraphemes(text: string): Grapheme[] {
  if (graphemeSegmenter) {
    return [...graphemeSegmenter.segment(text)].map(({ index, segment }) => ({
      start: index,
      end: index + segment.length,
      text: segment,
    }));
  }

  const graphemes: Grapheme[] = [];
  let index = 0;
  let start = 0;
  let cluster = "";

  for (const character of Array.from(text)) {
    if (!cluster) {
      start = index;
      cluster = character;
    } else if (continuesFallbackGrapheme(cluster, character)) {
      cluster += character;
    } else {
      graphemes.push({ start, end: index, text: cluster });
      start = index;
      cluster = character;
    }
    index += character.length;
  }

  if (cluster) graphemes.push({ start, end: index, text: cluster });
  return graphemes;
}

function continuesFallbackGrapheme(cluster: string, character: string) {
  const previous = previousCodePoint(cluster, cluster.length);
  return (
    graphemeExtender.test(character) ||
    previous === "\u200D" ||
    previous === devanagariVirama
  );
}

function normalizeMaxLength(maxLength: number) {
  if (!Number.isFinite(maxLength)) return DEFAULT_SEARCH_SNIPPET_LENGTH;
  return Math.max(0, Math.floor(maxLength));
}

function graphemeIndexAtOrAfter(graphemes: readonly Grapheme[], offset: number) {
  let index = 0;
  while (index < graphemes.length && graphemes[index].end <= offset) index += 1;
  return index;
}

function graphemeEndIndex(graphemes: readonly Grapheme[], offset: number) {
  let index = 0;
  while (index < graphemes.length && graphemes[index].start < offset) index += 1;
  return index;
}

function truncateAroundMatch(
  graphemes: readonly Grapheme[],
  matchStart: number,
  limit: number,
) {
  if (limit === 1) return ellipsis;

  const matchGrapheme = graphemes[matchStart]?.text ?? graphemes[0]?.text ?? "";
  return matchStart > 0 ? `${ellipsis}${matchGrapheme}` : `${matchGrapheme}${ellipsis}`;
}
