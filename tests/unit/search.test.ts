import { describe, expect, it } from "vitest";

import {
  isSectionNumberSearchQuery,
  normalizePublishedLawSearchQuery,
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
  });
});
