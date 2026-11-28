/**
 * Paragraph indentation is deliberately stored as a small integer in the
 * existing TipTap paragraph attributes. Keeping these values in one place
 * makes the editor, serialized JSON, and read-only legal reader agree.
 */
export const MAX_PARAGRAPH_INDENT = 5;
export const PARAGRAPH_INDENT_WIDTH_EM = 2;

export function normalizedParagraphIndent(value: unknown) {
  const indent = typeof value === "number" ? value : Number(value);

  return Number.isInteger(indent)
    ? Math.min(MAX_PARAGRAPH_INDENT, Math.max(0, indent))
    : 0;
}
