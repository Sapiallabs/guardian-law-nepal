import { describe, expect, it } from "vitest";

import { isCommunityContentOwner } from "@/modules/community/ownership";

describe("Community content ownership", () => {
  it("allows the original author to edit their own question, answer, and reply", () => {
    for (const contentType of ["question", "answer", "reply"]) {
      expect(isCommunityContentOwner(`author-${contentType}`, `author-${contentType}`)).toBe(true);
    }
  });

  it("does not grant another user authoring access, including an administrator", () => {
    expect(isCommunityContentOwner("original-author", "another-user")).toBe(false);
    expect(isCommunityContentOwner("original-author", "super-admin-user")).toBe(false);
  });
});
