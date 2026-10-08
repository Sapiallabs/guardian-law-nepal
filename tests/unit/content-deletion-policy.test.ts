import { describe, expect, it } from "vitest";

import {
  getChapterDeletionBlockReason,
  getSectionDeletionBlockReason,
  type SectionDeletionPolicyInput,
} from "@/modules/legal/content-deletion-policy";

const safeDraft: SectionDeletionPolicyInput = {
  currentPublishedRevisionId: null,
  hasAmendmentActions: false,
  hasAnnotations: false,
  hasBookmarks: false,
  hasEditorNotes: false,
  hasRecentViews: false,
  hasRelatedProvisionLinks: false,
  revisionStatuses: ["DRAFT"],
  sectionStatus: "DRAFT",
};

describe("legal-content deletion policy", () => {
  it("allows an isolated, unpublished draft section", () => {
    expect(getSectionDeletionBlockReason(safeDraft)).toBeNull();
  });

  it("protects published and historical section revisions", () => {
    expect(
      getSectionDeletionBlockReason({
        ...safeDraft,
        currentPublishedRevisionId: "published-revision",
      }),
    ).toBe("section-has-published-revision-history");
    expect(
      getSectionDeletionBlockReason({
        ...safeDraft,
        revisionStatuses: ["PUBLISHED", "DRAFT"],
      }),
    ).toBe("section-has-published-revision-history");
  });

  it("protects sections with dependent legal or private records", () => {
    expect(
      getSectionDeletionBlockReason({ ...safeDraft, hasBookmarks: true }),
    ).toBe("section-has-bookmarks");
    expect(
      getSectionDeletionBlockReason({ ...safeDraft, hasAmendmentActions: true }),
    ).toBe("section-has-amendment-actions");
    expect(
      getSectionDeletionBlockReason({ ...safeDraft, hasRelatedProvisionLinks: true }),
    ).toBe("section-has-related-provision-links");
    expect(
      getSectionDeletionBlockReason({ ...safeDraft, hasAnnotations: true }),
    ).toBe("section-has-annotations");
    expect(
      getSectionDeletionBlockReason({ ...safeDraft, hasEditorNotes: true }),
    ).toBe("section-has-editor-notes");
    expect(
      getSectionDeletionBlockReason({ ...safeDraft, hasRecentViews: true }),
    ).toBe("section-has-recent-views");
  });

  it("never lets a chapter deletion cascade into sections", () => {
    expect(
      getChapterDeletionBlockReason({ hasAmendmentActions: false, sectionCount: 12 }),
    ).toBe("chapter-has-sections");
    expect(
      getChapterDeletionBlockReason({ hasAmendmentActions: true, sectionCount: 0 }),
    ).toBe("chapter-has-dependent-records");
    expect(
      getChapterDeletionBlockReason({ hasAmendmentActions: false, sectionCount: 0 }),
    ).toBeNull();
  });
});
