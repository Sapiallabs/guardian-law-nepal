import { describe, expect, it } from "vitest";

import {
  deriveCommunityQuestionTitle,
  withoutCommunityCitationMarkers,
} from "@/modules/community/question-title";

describe("Community question preview titles", () => {
  it("derives a concise title from the first meaningful body sentence", () => {
    expect(
      deriveCommunityQuestionTitle("  Can a tenant document repair requests?  The landlord has stopped responding. "),
    ).toBe("Can a tenant document repair requests?");
  });

  it("keeps a useful preview without creating a repeated untitled placeholder", () => {
    const body = "A detailed practical question that has no punctuation but is still long enough to need a concise listing preview ".repeat(3);
    const title = deriveCommunityQuestionTitle(body);

    expect(title).toMatch(/^A detailed practical question/);
    expect(title).toHaveLength(158);
    expect(title).not.toBe("Untitled Question");
  });

  it("keeps raw citation markers out of derived and historical display titles", () => {
    expect(deriveCommunityQuestionTitle("What does this provision require? [1] More context.")).toBe(
      "What does this provision require?",
    );
    expect(withoutCommunityCitationMarkers("A title [1, 2] with sources [3]")).toBe(
      "A title with sources",
    );
  });
});
