import { describe, expect, it } from "vitest";

import {
  readerChangeSummary,
  resolveRevisionReason,
} from "@/modules/legal/revision-classification";

describe("revision classification", () => {
  it("treats a section's first publication as initial", () => {
    expect(resolveRevisionReason({ hasCurrentPublishedRevision: false, amendmentLinked: false })).toBe("INITIAL");
  });

  it("treats later ordinary revisions as corrections", () => {
    expect(resolveRevisionReason({ hasCurrentPublishedRevision: true, amendmentLinked: false })).toBe("CORRECTION");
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
