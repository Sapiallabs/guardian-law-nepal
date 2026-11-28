import { describe, expect, it } from "vitest";

import { parseCommunityContent } from "@/modules/community/content";

describe("Community content safety boundary", () => {
  it("keeps an allowlisted formatted document and produces searchable text", () => {
    const content = parseCommunityContent(JSON.stringify({
      type: "doc",
      content: [{
        type: "paragraph",
        attrs: { ignored: "value" },
        content: [{ type: "text", text: "A cited professional answer", marks: [{ type: "bold" }] }],
      }],
    }));
    expect(content.text).toBe("A cited professional answer");
    expect(content.json).toEqual({
      type: "doc",
      content: [{ type: "paragraph", content: [{ type: "text", text: "A cited professional answer", marks: [{ type: "bold" }] }] }],
    });
  });

  it("rejects raw HTML-like nodes and file-bearing image nodes", () => {
    expect(() => parseCommunityContent({ type: "doc", content: [{ type: "image", attrs: { src: "upload.pdf" } }] })).toThrow("unsupported format");
    expect(() => parseCommunityContent({ type: "doc", content: [{ type: "paragraph", content: [] }] })).toThrow("cannot be empty");
  });
});
