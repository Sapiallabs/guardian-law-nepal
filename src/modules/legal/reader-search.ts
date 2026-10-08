import {
  findSearchTextMatches,
  type SearchTextMatch,
} from "./search-presentation";
import {
  amendmentCitationNodeType,
  collectAmendmentCitations,
} from "./citations";

export type ReaderSearchContext = {
  exactPhrase: boolean;
  query: string;
  terms: readonly string[];
};

type RichNode = {
  content?: unknown;
  text?: unknown;
  type?: unknown;
};

/**
 * Mirrors ReaderContent's UTF-16 text-node offsets. It intentionally does
 * not use database contentText, whose block separators differ from the DOM.
 */
export function getReaderDocumentText(content: unknown): string {
  if (!isRichNode(content)) return "";
  const citationNumbers = getReaderCitationNumbers(content);
  return flattenReaderText(content, citationNumbers);
}

/**
 * The reader renders descriptions after the legal text. Keeping that derived
 * text in this projection makes reader search and annotation offsets agree
 * without introducing a second persisted representation.
 */
export function getReaderRenderedText(content: unknown): string {
  const legalText = getReaderDocumentText(content);
  const citations = collectAmendmentCitations(content);
  return `${legalText}${citations.map((citation) => citation.description).join("")}`;
}

export function getReaderCitationNumbers(content: unknown) {
  const citationNumbers = new WeakMap<object, number>();
  let count = 0;

  const visit = (node: unknown) => {
    if (!isRichNode(node)) return;
    if (node.type === amendmentCitationNodeType) {
      citationNumbers.set(node, ++count);
      return;
    }
    if (Array.isArray(node.content)) node.content.forEach(visit);
  };

  visit(content);
  return citationNumbers;
}

function flattenReaderText(
  content: unknown,
  citationNumbers: WeakMap<object, number>,
): string {
  if (!isRichNode(content)) return "";
  if (content.type === "text") {
    return typeof content.text === "string" ? content.text : "";
  }
  if (content.type === amendmentCitationNodeType) {
    return String(citationNumbers.get(content) || "");
  }
  if (!Array.isArray(content.content)) return "";
  const children = content.content
    .map((child) => flattenReaderText(child, citationNumbers))
    .join("");
  // ReaderContent renders a screen-reader-hidden separator after each table
  // cell. It gives adjacent statutory cells a word boundary while retaining a
  // stable, shared offset model for highlights and private annotations.
  return content.type === "tableCell" || content.type === "tableHeader"
    ? `${children} `
    : children;
}

export function findReaderSearchMatches(
  content: unknown,
  context: ReaderSearchContext,
): SearchTextMatch[] {
  return findSearchTextMatches(getReaderRenderedText(content), context.terms);
}

export function initialReaderSearchMatchIndex(matchCount: number): number | null {
  return matchCount > 0 ? 0 : null;
}

/** Keeps navigation within the current section rather than wrapping elsewhere. */
export function nextReaderSearchMatchIndex(
  currentIndex: number | null,
  matchCount: number,
): number | null {
  if (!matchCount) return null;
  if (currentIndex === null) return 0;
  return Math.min(currentIndex + 1, matchCount - 1);
}

/** Keeps navigation within the current section rather than wrapping elsewhere. */
export function previousReaderSearchMatchIndex(
  currentIndex: number | null,
  matchCount: number,
): number | null {
  if (!matchCount) return null;
  if (currentIndex === null) return 0;
  return Math.max(currentIndex - 1, 0);
}

/** Removes only temporary reader-search context from a same-section URL. */
export function clearReaderSearchHref(
  pathname: string,
  searchParams: URLSearchParams,
): string {
  const next = new URLSearchParams(searchParams);
  next.delete("search");
  const query = next.toString();
  return query ? `${pathname}?${query}` : pathname;
}

function isRichNode(value: unknown): value is RichNode {
  return typeof value === "object" && value !== null;
}
