import { describe, expect, it } from "vitest";

import {
  readerChangeSummary,
  resolveRevisionReason,
} from "@/modules/legal/revision-classification";

describe("revision classification", () => {
  it("treats a section's first publication as initial", () => {
    expect(resolveRevisionReason({ hasCurrentPublishedRevision: false, amendmentLinked: false })).toBe("INITIAL");
  });

  it("requires a classification for later ordinary revisions", () => {
    expect(() => resolveRevisionReason({ hasCurrentPublishedRevision: true, amendmentLinked: false })).toThrow("Choose whether");
    expect(resolveRevisionReason({ hasCurrentPublishedRevision: true, amendmentLinked: false, requestedReason: "CORRECTION" })).toBe("CORRECTION");
  });

  it("forces amendment-linked revisions to legal changes", () => {
    expect(resolveRevisionReason({ hasCurrentPublishedRevision: true, amendmentLinked: true, requestedReason: "CORRECTION" })).toBe("LEGAL_CHANGE");
  });

  it("excludes corrections from the reader change count", () => {
    expect(readerChangeSummary(0)).toBe("No amendments till date");
    expect(readerChangeSummary(2)).toBe("Amendment history");
  });
});
