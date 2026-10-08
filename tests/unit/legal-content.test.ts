import { describe, expect, it } from "vitest";
import { emptyDocument, extractPlainText } from "@/modules/legal/rich-text";

describe("legal draft content", () => {
  it("extracts searchable plain text without changing structured legal content", () => {
    const content = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "(1) A company shall comply." }] }, { type: "bulletList", content: [{ type: "listItem", content: [{ type: "paragraph", content: [{ type: "text", text: "(a) First condition" }] }] }] }] };
    expect(extractPlainText(content)).toContain("(1) A company shall comply.");
    expect(extractPlainText(content)).toContain("(a) First condition");
    expect(emptyDocument.type).toBe("doc");
  });

  it("includes table-cell text in searchable plain text without rewriting the table node", () => {
    const content = {
      type: "doc",
      content: [
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Particulars" }] }] },
                { type: "tableHeader", content: [{ type: "paragraph", content: [{ type: "text", text: "Amount" }] }] },
              ],
            },
            {
              type: "tableRow",
              content: [
                { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "Capital" }] }] },
                { type: "tableCell", content: [{ type: "paragraph", content: [{ type: "text", text: "10,000" }] }] },
              ],
            },
          ],
        },
      ],
    };

    expect(extractPlainText(content)).toContain("Capital");
    expect(extractPlainText(content)).toContain("10,000");
    expect(content.content[0].type).toBe("table");
  });
});
