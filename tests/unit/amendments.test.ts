import { describe, expect, it } from "vitest";

import { actionTypes } from "@/modules/legal/amendment-actions";
import { readerChangeSummary, resolveRevisionReason } from "@/modules/legal/revision-classification";

describe("amendment workflow rules", () => {
  it("supports every approved amendment action", () => {
    expect(actionTypes).toEqual(["ADD", "MODIFY", "REPLACE", "REPEAL", "RENUMBER"]);
  });

  it("keeps corrections out of reader legal-change summaries", () => {
    expect(resolveRevisionReason({ hasCurrentPublishedRevision: true, amendmentLinked: false, requestedReason: "CORRECTION" })).toBe("CORRECTION");
    expect(readerChangeSummary(0)).toBe("No amendments till date");
  });
});
