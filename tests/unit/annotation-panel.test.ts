import { describe, expect, it } from "vitest";

import { annotationDisplayNumber } from "@/modules/legal/user-comments";

describe("user comments display numbering", () => {
  it("uses rendered list order rather than a database serial number", () => {
    expect([0, 1, 2].map(annotationDisplayNumber)).toEqual([1, 2, 3]);
  });
});
