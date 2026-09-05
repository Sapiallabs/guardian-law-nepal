import { describe, expect, it } from "vitest";
import { normalizeSectionNumber } from "@/modules/legal/labels";
import { isActiveReaderSection, sectionReaderHref } from "@/modules/legal/reader-navigation";
import { toggleChapter } from "@/modules/legal/chapter-toggle";

describe("law reader navigation labels", () => {
  it("removes duplicated Section prefixes without changing the section identity", () => {
    expect(normalizeSectionNumber("section 2")).toBe("2");
    expect(normalizeSectionNumber("2")).toBe("2");
  });

  it("toggles chapters independently so an active chapter can be collapsed", () => {
    expect(toggleChapter(["chapter-1"], "chapter-1")).toEqual([]);
    expect(toggleChapter([], "chapter-1")).toEqual(["chapter-1"]);
    expect(toggleChapter(["chapter-1"], "chapter-2")).toEqual(["chapter-1", "chapter-2"]);
  });

  it("uses stable UUID section URLs and keeps the selected item active for history routes", () => {
    const href = sectionReaderHref("companies-act", "section-uuid");
    expect(href).toBe("/laws/companies-act/sections/section-uuid");
    expect(isActiveReaderSection(href, "companies-act", "section-uuid")).toBe(true);
    expect(isActiveReaderSection(`${href}/history`, "companies-act", "section-uuid")).toBe(true);
    expect(isActiveReaderSection(href, "companies-act", "another-section")).toBe(false);
  });
});
