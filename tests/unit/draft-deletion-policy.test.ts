import { describe, expect, it } from "vitest";

import {
  getDraftDeletionBlockReason,
  hasPublishedInstrumentHistory,
  type DraftDeletionPolicyInput,
} from "@/modules/legal/draft-deletion-policy";

const draftOnly: DraftDeletionPolicyInput = {
  instrumentStatus: "DRAFT",
  sections: [{ status: "DRAFT", currentPublishedRevisionId: null }],
  revisionStatuses: ["DRAFT"],
  amendmentStatuses: ["DRAFT"],
  editorNoteStatuses: ["DRAFT"],
};

describe("draft instrument deletion policy", () => {
  it("allows an instrument containing only unpublished draft content", () => {
    expect(getDraftDeletionBlockReason(draftOnly)).toBeNull();
    expect(hasPublishedInstrumentHistory(draftOnly)).toBe(false);
  });

  it("blocks an instrument with a current or historical published revision", () => {
    expect(
      getDraftDeletionBlockReason({
        ...draftOnly,
        instrumentStatus: "PUBLISHED",
      }),
    ).toBe("Published instruments cannot be deleted.");
    expect(
      getDraftDeletionBlockReason({
        ...draftOnly,
        sections: [
          { status: "DRAFT", currentPublishedRevisionId: "revision-1" },
        ],
      }),
    ).toBe("This instrument has published legal history and cannot be deleted.");
    expect(
      hasPublishedInstrumentHistory({
        ...draftOnly,
        revisionStatuses: ["PUBLISHED", "DRAFT"],
      }),
    ).toBe(true);
  });

  it("blocks published amendment and editorial history", () => {
    expect(
      getDraftDeletionBlockReason({
        ...draftOnly,
        amendmentStatuses: ["PUBLISHED"],
      }),
    ).toBe("This instrument has published amendment history and cannot be deleted.");
    expect(
      getDraftDeletionBlockReason({
        ...draftOnly,
        editorNoteStatuses: ["PUBLISHED"],
      }),
    ).toBe("This instrument has published editorial content and cannot be deleted.");
  });
});
