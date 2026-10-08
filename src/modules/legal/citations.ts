export const amendmentCitationNodeType = "amendmentCitation";

type RichNode = {
  attrs?: unknown;
  content?: unknown;
  type?: unknown;
};

export type AmendmentCitation = {
  citationId: string;
  description: string;
  number: number;
};

/**
 * Citations live inline in the section's existing TipTap JSON. Their visible
 * numbers are deliberately derived each time from document order, never saved.
 */
export function collectAmendmentCitations(content: unknown): AmendmentCitation[] {
  const citations: Omit<AmendmentCitation, "number">[] = [];

  visitRichNodes(content, (node) => {
    if (node.type !== amendmentCitationNodeType) return;
    const attrs = asRecord(node.attrs);
    citations.push({
      citationId: typeof attrs?.citationId === "string" ? attrs.citationId : "",
      description: typeof attrs?.description === "string" ? attrs.description : "",
    });
  });

  return citations.map((citation, index) => ({ ...citation, number: index + 1 }));
}

export function citationNumbersById(content: unknown) {
  return new Map(
    collectAmendmentCitations(content).map((citation) => [
      citation.citationId,
      citation.number,
    ]),
  );
}

/** Returns a publish-time message for structurally invalid citation JSON. */
export function amendmentCitationValidationError(content: unknown): string | null {
  const citations = collectAmendmentCitations(content);
  const knownIds = new Set<string>();

  for (const citation of citations) {
    if (!isCitationId(citation.citationId)) {
      return `Citation ${citation.number} does not have a valid amendment citation identity.`;
    }
    if (!citation.description.trim()) {
      return `Citation ${citation.number} does not have a valid amendment citation description.`;
    }
    if (knownIds.has(citation.citationId)) {
      return `Citation ${citation.number} has a duplicate amendment citation identity.`;
    }
    knownIds.add(citation.citationId);
  }

  return null;
}

/** Section scope keeps rendered anchors unique when multiple readers coexist. */
export function citationTargetId(sectionId: string, citationId: string) {
  return `amendment-citation-${encodeURIComponent(sectionId)}-${encodeURIComponent(citationId)}`;
}

export function citationTargetHref(sectionId: string, citationId: string) {
  return `#${citationTargetId(sectionId, citationId)}`;
}

export function isAmendmentCitationNode(value: unknown): value is RichNode {
  return (
    typeof value === "object" &&
    value !== null &&
    (value as RichNode).type === amendmentCitationNodeType
  );
}

function isCitationId(value: string) {
  return /^cit_[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    value,
  );
}

function visitRichNodes(value: unknown, visit: (node: RichNode) => void) {
  if (typeof value !== "object" || value === null) return;
  const node = value as RichNode;
  visit(node);
  if (!Array.isArray(node.content)) return;
  for (const child of node.content) visitRichNodes(child, visit);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null
    ? (value as Record<string, unknown>)
    : null;
}
