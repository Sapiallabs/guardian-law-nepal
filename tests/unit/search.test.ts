import { describe, expect, it } from "vitest";

import {
  getSectionNumberSearchQuery,
  isSectionNumberSearchQuery,
  MAXIMUM_SEARCH_QUERY_LENGTH,
  normalizePublishedLawSearchQuery,
  parsePublishedLawSearchQuery,
  tokenizePublishedLawSearchQuery,
} from "@/modules/legal/search-query";

describe("published-law search normalization", () => {
  it("preserves one-character and inserted-provision section identifiers", () => {
    expect(normalizePublishedLawSearchQuery("1")).toBe("1");
    expect(normalizePublishedLawSearchQuery("22A")).toBe("22A");
    expect(isSectionNumberSearchQuery("22A")).toBe(true);
  });

  it("rejects non-meaningful one-letter text queries", () => {
    expect(normalizePublishedLawSearchQuery("a")).toBeNull();
    expect(normalizePublishedLawSearchQuery("  ")).toBeNull();
    expect(
      normalizePublishedLawSearchQuery("company ".repeat(MAXIMUM_SEARCH_QUERY_LENGTH)),
    ).toBeNull();
  });

  it("extracts individual keyword terms and recognizes labelled provision numbers", () => {
    expect(tokenizePublishedLawSearchQuery("Company, distribute dividends")).toEqual([
      "Company",
      "distribute",
      "dividends",
    ]);
    expect(tokenizePublishedLawSearchQuery("company, registration.")).toEqual([
      "company",
      "registration",
    ]);
    expect(getSectionNumberSearchQuery("Section 3")).toBe("3");
    expect(isSectionNumberSearchQuery("Section 3")).toBe(true);
  });

  it("treats a fully quoted query as an exact phrase while keeping normal keywords separate", () => {
    expect(parsePublishedLawSearchQuery('"minimum of seven promoters"')).toEqual({
      exactPhrase: "minimum of seven promoters",
      normalized: "minimum of seven promoters",
      sectionNumber: null,
      terms: ["minimum of seven promoters"],
    });
    expect(parsePublishedLawSearchQuery("minimum seven promoters")).toMatchObject({
      exactPhrase: null,
      terms: ["minimum", "seven", "promoters"],
    });
  });
});
