import { describe, expect, it } from "vitest";

import {
  clearReaderSearchHref,
  findReaderSearchMatches,
  getReaderRenderedText,
  initialReaderSearchMatchIndex,
  nextReaderSearchMatchIndex,
  previousReaderSearchMatchIndex,
  type ReaderSearchContext,
} from "@/modules/legal/reader-search";

const documentContent = {
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [{ type: "text", text: "Opening recital. " }],
    },
    {
      type: "paragraph",
      content: [
        { type: "text", text: "The Company shall apply for " },
        { type: "text", text: "registration before the Registrar." },
      ],
    },
    {
      type: "bulletList",
      content: [
        {
          type: "listItem",
          content: [
            {
              type: "paragraph",
              content: [
                { type: "text", text: "Another company must register." },
              ],
            },
          ],
        },
      ],
    },
  ],
};

function context(
  query: string,
  terms: readonly string[],
  exactPhrase = false,
): ReaderSearchContext {
  return { query, terms, exactPhrase };
}

describe("reader search presentation", () => {
  it("uses the same flattened text-node order as the reader", () => {
    expect(getReaderRenderedText(documentContent)).toBe(
      "Opening recital. The Company shall apply for registration before the Registrar.Another company must register.",
    );
  });

  it("finds separate normal-query terms mid-paragraph, case-insensitively", () => {
    const text = getReaderRenderedText(documentContent);
    const matches = findReaderSearchMatches(
      documentContent,
      context("company registration", ["company", "registration"]),
    );

    expect(matches.map((match) => text.slice(match.start, match.end))).toEqual([
      "Company",
      "registration",
      "company",
    ]);
    expect(matches[0].start).toBe("Opening recital. The ".length);
  });

  it("counts multiple matches and preserves Nepali text", () => {
    const nepaliContent = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "कम्पनी वार्षिक विवरण पेश गर्नेछ। कम्पनी दर्ता हुनेछ।" },
          ],
        },
      ],
    };
    const text = getReaderRenderedText(nepaliContent);
    const matches = findReaderSearchMatches(
      nepaliContent,
      context("कम्पनी वार्षिक", ["कम्पनी", "वार्षिक"]),
    );

    expect(matches.map((match) => text.slice(match.start, match.end))).toEqual([
      "कम्पनी",
      "वार्षिक",
      "कम्पनी",
    ]);
  });

  it("treats an exact phrase as one continuous match, including formatted leaves", () => {
    const phraseContent = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "A minimum of " },
            { type: "text", text: "seven promoters is required." },
          ],
        },
      ],
    };
    const text = getReaderRenderedText(phraseContent);
    const matches = findReaderSearchMatches(
      phraseContent,
      context('"minimum of seven promoters"', ["minimum of seven promoters"], true),
    );

    expect(matches).toHaveLength(1);
    expect(text.slice(matches[0].start, matches[0].end)).toBe(
      "minimum of seven promoters",
    );
  });

  it("handles no-match, initial state, and bounded next/previous navigation", () => {
    expect(
      findReaderSearchMatches(documentContent, context("missing", ["missing"])),
    ).toEqual([]);
    expect(initialReaderSearchMatchIndex(3)).toBe(0);
    expect(initialReaderSearchMatchIndex(0)).toBeNull();
    expect(nextReaderSearchMatchIndex(0, 3)).toBe(1);
    expect(nextReaderSearchMatchIndex(2, 3)).toBe(2);
    expect(previousReaderSearchMatchIndex(2, 3)).toBe(1);
    expect(previousReaderSearchMatchIndex(0, 3)).toBe(0);
    expect(nextReaderSearchMatchIndex(null, 0)).toBeNull();
  });

  it("clears only search context while retaining same-section parameters", () => {
    expect(
      clearReaderSearchHref(
        "/laws/companies-act/sections/section-3",
        new URLSearchParams("search=company&tab=notes&mode=reader"),
      ),
    ).toBe("/laws/companies-act/sections/section-3?tab=notes&mode=reader");
  });
});
