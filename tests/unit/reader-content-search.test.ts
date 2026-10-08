import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ReaderContent, type ReaderAnnotation } from "@/components/legal/reader-content";
import { findReaderSearchMatches } from "@/modules/legal/reader-search";

describe("reader search highlighting", () => {
  it("renders safe temporary search marks while preserving overlapping private annotations", () => {
    const content = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: '<script>alert("not executable")</script> Company registration',
            },
          ],
        },
      ],
    };
    const annotations: ReaderAnnotation[] = [
      {
        id: "annotation-1",
        selectedText: "Company registration",
        anchor: { start: 41, end: 61 },
        comments: [{ id: "comment-1", commentContent: "Private note" }],
      },
    ];
    const originalContent = structuredClone(content);
    const originalAnnotations = structuredClone(annotations);
    const searchMatches = findReaderSearchMatches(content, {
      exactPhrase: false,
      query: "company registration",
      terms: ["company", "registration"],
    });

    const markup = renderToStaticMarkup(
      createElement(ReaderContent, {
        activeSearchMatchIndex: 0,
        annotations,
        content,
        searchMatches,
      }),
    );

    expect(markup).toContain('data-search-highlight="true"');
    expect(markup).toContain('data-search-match="0"');
    expect(markup).toContain("bg-yellow-300/80");
    expect(markup).toContain("data-annotation-control=\"true\"");
    expect(markup.match(/data-annotation-control/g)).toHaveLength(1);
    expect(markup).toContain("&lt;script&gt;");
    expect(markup).toContain("&lt;/script&gt;");
    expect(markup).not.toContain("<script>");
    expect(content).toEqual(originalContent);
    expect(annotations).toEqual(originalAnnotations);
  });

  it("renders no search mark for a safe no-match fallback", () => {
    const content = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "Current published legal text." }],
        },
      ],
    };
    const markup = renderToStaticMarkup(
      createElement(ReaderContent, {
        annotations: [],
        content,
        searchMatches: findReaderSearchMatches(content, {
          exactPhrase: false,
          query: "missing",
          terms: ["missing"],
        }),
      }),
    );

    expect(markup).not.toContain("data-search-highlight");
    expect(markup).toContain("Current published legal text.");
  });

  it("renders rich-text tables with responsive markup and searchable cell text", () => {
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
    const searchMatches = findReaderSearchMatches(content, {
      exactPhrase: false,
      query: "Capital",
      terms: ["Capital"],
    });
    const markup = renderToStaticMarkup(
      createElement(ReaderContent, {
        annotations: [],
        content,
        searchMatches,
      }),
    );

    expect(searchMatches).toHaveLength(1);
    expect(markup).toContain("overflow-x-auto");
    expect(markup).toContain("<table");
    expect(markup).toContain("<th");
    expect(markup).toContain("Capital");
    expect(markup).toContain('data-search-highlight="true"');
  });
});
