import { describe, expect, it } from "vitest";

import {
  orderSections,
  parseSectionPosition,
  planSectionReposition,
} from "@/modules/legal/section-repositioning";

const sectionIds = {
  six: "00000000-0000-4000-8000-000000000006",
  seven: "00000000-0000-4000-8000-000000000007",
  eight: "00000000-0000-4000-8000-000000000008",
  nine: "00000000-0000-4000-8000-000000000009",
  missing: "00000000-0000-4000-8000-000000000099",
} as const;

type TestSection = {
  id: string;
  sectionNumber: string;
  sortOrder: number;
  createdAt: Date;
  revisionId: string;
  annotationId: string;
  bookmarkId: string;
  linkId: string;
};

function section(
  id: string,
  sectionNumber: string,
  sortOrder: number,
  createdAt: string,
): TestSection {
  return {
    id,
    sectionNumber,
    sortOrder,
    createdAt: new Date(createdAt),
    revisionId: `revision-${sectionNumber}`,
    annotationId: `annotation-${sectionNumber}`,
    bookmarkId: `bookmark-${sectionNumber}`,
    linkId: `link-${sectionNumber}`,
  };
}

function standardSections(): TestSection[] {
  return [
    section(sectionIds.six, "6", 4, "2026-01-01T00:00:00.000Z"),
    section(sectionIds.eight, "8", 5, "2026-01-02T00:00:00.000Z"),
    section(sectionIds.seven, "7", 6, "2026-01-03T00:00:00.000Z"),
  ];
}

describe("section repositioning", () => {
  it("parses each supported placement and rejects malformed requests", () => {
    expect(parseSectionPosition(" KEEP ")).toEqual({ kind: "KEEP" });
    expect(parseSectionPosition("BEGINNING")).toEqual({ kind: "BEGINNING" });
    expect(parseSectionPosition("END")).toEqual({ kind: "END" });
    expect(parseSectionPosition(`BEFORE:${sectionIds.six}`)).toEqual({
      kind: "BEFORE",
      targetSectionId: sectionIds.six,
    });
    expect(parseSectionPosition(`AFTER:${sectionIds.eight}`)).toEqual({
      kind: "AFTER",
      targetSectionId: sectionIds.eight,
    });

    expect(() => parseSectionPosition(undefined)).toThrow(
      "A section position is required.",
    );
    expect(() => parseSectionPosition("AFTER:not-a-uuid")).toThrow(
      "The selected section position is invalid.",
    );
    expect(() => parseSectionPosition("after:" + sectionIds.six)).toThrow(
      "The selected section position is invalid.",
    );
  });

  it("moves Section 7 after Section 6 while preserving permanent section data", () => {
    const sections = standardSections();
    const source = sections.find(({ id }) => id === sectionIds.seven)!;

    const plan = planSectionReposition(sections, source.id, {
      kind: "AFTER",
      targetSectionId: sectionIds.six,
    });

    expect(plan.orderedSections.map(({ id }) => id)).toEqual([
      sectionIds.six,
      sectionIds.seven,
      sectionIds.eight,
    ]);
    expect(plan.changes).toMatchObject([
      { id: sectionIds.six, oldSortOrder: 4, newSortOrder: 4 },
      { id: sectionIds.seven, oldSortOrder: 6, newSortOrder: 5 },
      { id: sectionIds.eight, oldSortOrder: 5, newSortOrder: 6 },
    ]);
    expect(plan.oldPreviousSectionId).toBe(sectionIds.eight);
    expect(plan.newPreviousSectionId).toBe(sectionIds.six);
    expect(plan.newNextSectionId).toBe(sectionIds.eight);
    expect(plan.targetSection).toBe(sections[0]);
    expect(plan.orderedSections[1]).toBe(source);
    expect(plan.orderedSections[1]).toMatchObject({
      id: sectionIds.seven,
      sectionNumber: "7",
      revisionId: "revision-7",
      annotationId: "annotation-7",
      bookmarkId: "bookmark-7",
      linkId: "link-7",
    });
  });

  it("places a section before the selected target", () => {
    const plan = planSectionReposition(standardSections(), sectionIds.seven, {
      kind: "BEFORE",
      targetSectionId: sectionIds.eight,
    });

    expect(plan.orderedSections.map(({ sectionNumber }) => sectionNumber)).toEqual([
      "6",
      "7",
      "8",
    ]);
    expect(plan.movedSection).toMatchObject({
      id: sectionIds.seven,
      oldPosition: 3,
      newPosition: 2,
    });
  });

  it("places sections at the beginning and at the end", () => {
    const atBeginning = planSectionReposition(
      standardSections(),
      sectionIds.seven,
      { kind: "BEGINNING" },
    );
    const atEnd = planSectionReposition(
      standardSections(),
      sectionIds.six,
      { kind: "END" },
    );

    expect(atBeginning.orderedSections.map(({ id }) => id)).toEqual([
      sectionIds.seven,
      sectionIds.six,
      sectionIds.eight,
    ]);
    expect(atEnd.orderedSections.map(({ id }) => id)).toEqual([
      sectionIds.eight,
      sectionIds.seven,
      sectionIds.six,
    ]);
  });

  it("rejects a missing source, a missing target, and a self-relative move", () => {
    const sections = standardSections();

    expect(() =>
      planSectionReposition(sections, sectionIds.missing, { kind: "END" }),
    ).toThrow("Section was not found in this chapter.");
    expect(() =>
      planSectionReposition(sections, sectionIds.seven, {
        kind: "AFTER",
        targetSectionId: sectionIds.missing,
      }),
    ).toThrow("Target section was not found in this chapter.");
    expect(() =>
      planSectionReposition(sections, sectionIds.seven, {
        kind: "BEFORE",
        targetSectionId: sectionIds.seven,
      }),
    ).toThrow("A section cannot be positioned relative to itself.");
    expect(() =>
      planSectionReposition(
        sections,
        sectionIds.seven,
        { kind: "BOGUS" } as unknown as { kind: "END" },
      ),
    ).toThrow("The selected section position is invalid.");
  });

  it("orders duplicate and gapped values deterministically before normalizing them", () => {
    const sections = [
      section(sectionIds.nine, "9", 20, "2026-01-05T00:00:00.000Z"),
      section(sectionIds.eight, "8", 10, "2026-01-04T00:00:00.000Z"),
      section(sectionIds.seven, "7", 4, "2026-01-03T00:00:00.000Z"),
      section(sectionIds.six, "6", 4, "2026-01-01T00:00:00.000Z"),
    ];

    expect(orderSections(sections).map(({ id }) => id)).toEqual([
      sectionIds.six,
      sectionIds.seven,
      sectionIds.eight,
      sectionIds.nine,
    ]);

    const plan = planSectionReposition(sections, sectionIds.eight, {
      kind: "AFTER",
      targetSectionId: sectionIds.six,
    });

    expect(plan.orderedSections.map(({ id }) => id)).toEqual([
      sectionIds.six,
      sectionIds.eight,
      sectionIds.seven,
      sectionIds.nine,
    ]);
    expect(plan.changes.map(({ id, newSortOrder }) => ({ id, newSortOrder }))).toEqual([
      { id: sectionIds.six, newSortOrder: 4 },
      { id: sectionIds.eight, newSortOrder: 5 },
      { id: sectionIds.seven, newSortOrder: 6 },
      { id: sectionIds.nine, newSortOrder: 7 },
    ]);
    expect(new Set(plan.orderedSections.map(({ id }) => id))).toEqual(
      new Set(sections.map(({ id }) => id)),
    );
  });
});
