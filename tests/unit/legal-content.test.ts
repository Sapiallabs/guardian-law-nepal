import { describe, expect, it } from "vitest";
import { emptyDocument, extractPlainText } from "@/modules/legal/rich-text";

describe("legal draft content", () => {
  it("extracts searchable plain text without changing structured legal content", () => {
    const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "(1) A company shall comply." }] }, { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "(a) First condition" }] }] }] }] };
    expect(extractPlainText(content)).toContain("(1) A company shall comply.");
    expect(extractPlainText(content)).toContain("(a) First condition");
    expect(emptyDocument.type).toBe("doc");
  });
});
