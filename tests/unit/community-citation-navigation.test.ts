import { describe, expect, it } from "vitest";

import { resolveCommunityCitationNavigation } from "@/modules/community/citation-navigation";

const citedSection = {
  kind: "SECTION",
  referenceDocumentId: null,
  sectionId: "section-permanent-id",
  sectionRevisionId: "published-revision-id",
};

describe("Community citation navigation", () => {
  it("uses the current canonical route by permanent section ID after a renumbering", () => {
    expect(resolveCommunityCitationNavigation(citedSection, {
      id: "section-permanent-id",
      lawSlug: "renamed-companies-act",
      status: "ACTIVE",
    }, false)).toEqual({
      href: "/laws/renamed-companies-act/sections/section-permanent-id",
      isHistorical: false,
    });
  });

  it("takes a repealed source to its published historical reader version", () => {
    expect(resolveCommunityCitationNavigation(citedSection, {
      id: "section-permanent-id",
      lawSlug: "companies-act",
      status: "REPEALED",
    }, false)).toEqual({
      href: "/laws/companies-act/sections/section-permanent-id/revisions/published-revision-id",
      isHistorical: true,
    });
  });

  it("does not create reader links for unavailable or unpublished sources", () => {
    expect(resolveCommunityCitationNavigation(citedSection, undefined, false)).toEqual({
      href: null,
      isHistorical: false,
    });
    expect(resolveCommunityCitationNavigation({
      kind: "DOCUMENT",
      referenceDocumentId: "document-id",
      sectionId: null,
      sectionRevisionId: null,
    }, undefined, false)).toEqual({ href: null, isHistorical: false });
  });
});
