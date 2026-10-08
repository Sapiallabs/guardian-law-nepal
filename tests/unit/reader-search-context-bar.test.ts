import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ReaderSearchContextBar } from "@/components/legal/reader-search-context-bar";

describe("reader search context bar", () => {
  it("renders accessible navigation state for the first of multiple matches", () => {
    const markup = renderToStaticMarkup(
      createElement(ReaderSearchContextBar, {
        activeMatchIndex: 0,
        clearSearchHref: "/laws/companies-act/sections/section-3",
        onClear: () => {},
        onNext: () => {},
        onPrevious: () => {},
        query: "company",
        totalMatches: 3,
      }),
    );

    expect(markup).toContain("Search result for: ");
    expect(markup).toContain("1 of 3 matches");
    expect(markup).toContain('aria-label="Previous search match"');
    expect(markup).toContain('aria-label="Next search match"');
    expect(markup).toContain('aria-label="Clear search highlight"');
  });

  it("shows a safe no-match fallback without navigation controls", () => {
    const markup = renderToStaticMarkup(
      createElement(ReaderSearchContextBar, {
        activeMatchIndex: null,
        clearSearchHref: "/laws/companies-act/sections/section-3",
        onClear: () => {},
        onNext: () => {},
        onPrevious: () => {},
        query: '<script>alert("not executable")</script>',
        totalMatches: 0,
      }),
    );

    expect(markup).toContain("Search text was not found in this section.");
    expect(markup).not.toContain("Previous search match");
    expect(markup).not.toContain("Next search match");
    expect(markup).toContain("&lt;script&gt;");
    expect(markup).not.toContain("<script>");
  });
});
