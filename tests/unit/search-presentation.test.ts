import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { SearchResultSnippet } from "@/components/legal/search-result-snippet";
import {
  createSearchSnippet,
  splitSearchHighlightText,
} from "@/modules/legal/search-presentation";

describe("search result presentation", () => {
  it("centers a bounded excerpt around a late matching occurrence", () => {
    const opening = "Opening recital that does not contain the target. ".repeat(12);
    const text = `${opening}The company shall submit the annual return to the Registrar.`;
    const snippet = createSearchSnippet(text, ["annual return"], 96);

    expect(snippet).toContain("annual return");
    expect(snippet.startsWith("…")).toBe(true);
    expect(snippet).not.toMatch(/^Opening recital/);
    expect([...snippet].length).toBeLessThanOrEqual(96);
  });

  it("does not use unrelated opening body text for metadata-only matches", () => {
    expect(
      createSearchSnippet(
        "Opening legal text that does not contain the instrument title.",
        ["Companies Act 2063"],
      ),
    ).toBe("");
  });

  it("keeps Nepali text and emoji intact at truncation boundaries", () => {
    const text = `${"भूमिका विवरण ".repeat(20)}कम्पनी 😀 वार्षिक विवरण पेश गर्नुपर्नेछ।`;
    const snippet = createSearchSnippet(text, ["वार्षिक विवरण"], 72);

    expect(snippet).toContain("वार्षिक विवरण");
    expect(snippet).toContain("😀");
    expect(snippet).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/);
  });

  it("returns non-overlapping, case-insensitive highlights and prefers phrases", () => {
    expect(
      splitSearchHighlightText("Company registration permits company formation.", [
        "company",
        "company registration",
        "formation",
      ]),
    ).toEqual([
      { text: "Company registration", highlighted: true },
      { text: " permits ", highlighted: false },
      { text: "company", highlighted: true },
      { text: " ", highlighted: false },
      { text: "formation", highlighted: true },
      { text: ".", highlighted: false },
    ]);
    expect(
      splitSearchHighlightText("Accompanying company records", ["company"]),
    ).toEqual([
      { text: "Accompanying ", highlighted: false },
      { text: "company", highlighted: true },
      { text: " records", highlighted: false },
    ]);
  });

  it("renders escaped text with yellow mark elements instead of raw HTML", () => {
    const markup = renderToStaticMarkup(
      createElement(SearchResultSnippet, {
        terms: ["company"],
        text: '<script>alert("not executable")</script> Company registration',
      }),
    );

    expect(markup).toContain("<mark");
    expect(markup).toContain("bg-yellow-200/70");
    expect(markup).toContain("&lt;script&gt;");
    expect(markup).toContain("&lt;/script&gt;");
    expect(markup).not.toContain("<script>");
    expect(markup).toContain(">Company</mark>");
  });
});
