import { extractPlainText } from "@/modules/legal/rich-text";

type RichMark = { type: "bold" | "italic" | "underline" };
export type CommunityRichNode = {
  content?: CommunityRichNode[];
  marks?: RichMark[];
  text?: string;
  type: "bulletList" | "doc" | "hardBreak" | "heading" | "listItem" | "orderedList" | "paragraph" | "text";
};

const allowedTypes = new Set<CommunityRichNode["type"]>([
  "doc",
  "paragraph",
  "heading",
  "bulletList",
  "orderedList",
  "listItem",
  "hardBreak",
  "text",
]);
const allowedMarks = new Set<RichMark["type"]>(["bold", "italic", "underline"]);

export const emptyCommunityDocument: CommunityRichNode = {
  type: "doc",
  content: [{ type: "paragraph" }],
};

/**
 * Community text is stored as a small TipTap-compatible document.  This
 * whitelist is also the XSS boundary: URLs, raw HTML, images, files and
 * arbitrary node attributes are discarded before persistence.
 */
export function parseCommunityContent(value: unknown): {
  json: CommunityRichNode;
  text: string;
} {
  const raw = typeof value === "string" ? parseJson(value) : value;
  const json = normalizeNode(raw, true);
  const text = extractPlainText(json).trim();
  if (!text) throw new Error("Community content cannot be empty.");
  if (text.length > 50_000) throw new Error("Community content is too long.");
  return { json, text };
}

function parseJson(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    throw new Error("Community content is not valid formatted text.");
  }
}

function normalizeNode(value: unknown, root = false): CommunityRichNode {
  if (!value || typeof value !== "object") {
    throw new Error("Community content contains an invalid node.");
  }
  const candidate = value as {
    content?: unknown;
    marks?: unknown;
    text?: unknown;
    type?: unknown;
  };
  if (typeof candidate.type !== "string" || !allowedTypes.has(candidate.type as CommunityRichNode["type"])) {
    throw new Error("Community content contains an unsupported format.");
  }
  if (root && candidate.type !== "doc") {
    throw new Error("Community content must be a document.");
  }

  const type = candidate.type as CommunityRichNode["type"];
  if (type === "text") {
    if (typeof candidate.text !== "string" || !candidate.text.length) {
      throw new Error("Community content contains invalid text.");
    }
    return { type, text: candidate.text.slice(0, 50_000), marks: normalizeMarks(candidate.marks) };
  }
  if (type === "hardBreak") return { type };

  const content = Array.isArray(candidate.content)
    ? candidate.content.map((child) => normalizeNode(child))
    : [];
  if (type === "doc" && !content.length) {
    throw new Error("Community content cannot be empty.");
  }
  return { type, ...(content.length ? { content } : {}) };
}

function normalizeMarks(value: unknown): RichMark[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const marks = value.flatMap((mark) => {
    if (!mark || typeof mark !== "object") return [];
    const type = (mark as { type?: unknown }).type;
    return typeof type === "string" && allowedMarks.has(type as RichMark["type"])
      ? [{ type: type as RichMark["type"] }]
      : [];
  });
  return marks.length ? marks : undefined;
}
