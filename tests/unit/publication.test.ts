import { describe, expect, it } from "vitest";
import { publicationValidationError } from "@/modules/legal/publication";

const valid = { sectionId: "section-a", revisionSectionId: "section-a", status: "DRAFT", contentJson: { type: "doc", content: [{ type: "paragraph" }] }, contentText: "A company shall comply." };

describe("publication validation", () => {
  it("accepts a non-empty draft belonging to its section", () => expect(publicationValidationError(valid)).toBeNull());
  it("rejects published revision mutation and empty drafts", () => {
    expect(publicationValidationError({ ...valid, status: "PUBLISHED" })).toBe("Only drafts can be published.");
    expect(publicationValidationError({ ...valid, contentText: "  " })).toBe("Legal text cannot be empty.");
  });
  it("rejects a cross-section pointer attempt and invalid content", () => {
    expect(publicationValidationError({ ...valid, revisionSectionId: "section-b" })).toBe("Draft does not belong to this section.");
    expect(publicationValidationError({ ...valid, contentJson: {} })).toBe("Legal content is invalid.");
  });
});
