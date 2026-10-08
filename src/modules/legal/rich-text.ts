import { isAmendmentCitationNode } from "./citations";

export const emptyDocument = { type: "doc", content: [{ type: "paragraph" }] };

/**
 * Produces the database/search projection without rewriting the TipTap JSON.
 * Citation descriptions are deliberately included so the same revision's
 * amendment notes remain discoverable through the existing content-text index.
 */
export function extractPlainText(value: unknown): string {
  if (!value || typeof value !== "object") return "";
  const node = value as { attrs?: unknown; content?: unknown; text?: unknown };
  const own = typeof node.text === "string" ? node.text : "";
  const citationDescription = isAmendmentCitationNode(node)
    ? getCitationDescription(node.attrs)
    : "";
  const children = Array.isArray(node.content)
    ? node.content.map(extractPlainText).filter(Boolean).join("\n")
    : "";

  return [own, citationDescription, children]
    .filter(Boolean)
    .join(own || citationDescription ? "\n" : "")
    .trim();
}

function getCitationDescription(attrs: unknown) {
  if (!attrs || typeof attrs !== "object") return "";
  const description = (attrs as { description?: unknown }).description;
  return typeof description === "string" ? description.trim() : "";
}
