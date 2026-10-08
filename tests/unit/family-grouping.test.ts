import { describe, expect, it } from "vitest";

import {
  groupLegalFamilyInstruments,
  STANDALONE_INSTRUMENTS_GROUP_ID,
  STANDALONE_INSTRUMENTS_GROUP_TITLE,
} from "@/modules/legal/family-grouping";

type Family = {
  id: string;
  title: string;
};

type Instrument = {
  id: string;
  legalFamilyId: string | null;
  title: string;
};

const families: Family[] = [
  { id: "income-tax", title: "Income Tax" },
  { id: "companies", title: "Companies Law" },
  { id: "empty", title: "Empty Family" },
];

describe("legal-family instrument grouping", () => {
  it("keeps supplied family order and preserves each family's input instrument order", () => {
    const instruments: Instrument[] = [
      { id: "companies-regulation", legalFamilyId: "companies", title: "Companies Regulation" },
      { id: "income-act", legalFamilyId: "income-tax", title: "Income Tax Act" },
      { id: "companies-act", legalFamilyId: "companies", title: "Companies Act" },
      { id: "income-rules", legalFamilyId: "income-tax", title: "Income Tax Rules" },
    ];

    const groups = groupLegalFamilyInstruments(families, instruments);

    expect(groups.map((group) => group.id)).toEqual([
      "income-tax",
      "companies",
    ]);
    expect(groups[0]?.instruments.map((instrument) => instrument.id)).toEqual([
      "income-act",
      "income-rules",
    ]);
    expect(groups[1]?.instruments.map((instrument) => instrument.id)).toEqual([
      "companies-regulation",
      "companies-act",
    ]);
    expect(instruments.map((instrument) => instrument.id)).toEqual([
      "companies-regulation",
      "income-act",
      "companies-act",
      "income-rules",
    ]);
  });

  it("omits empty supplied families by default and can include them explicitly", () => {
    const instruments: Instrument[] = [
      { id: "income-act", legalFamilyId: "income-tax", title: "Income Tax Act" },
    ];

    expect(
      groupLegalFamilyInstruments(families, instruments).map((group) => group.id),
    ).toEqual(["income-tax"]);

    const includingEmpty = groupLegalFamilyInstruments(families, instruments, {
      includeEmptyFamilies: true,
    });
    expect(includingEmpty.map((group) => group.id)).toEqual([
      "income-tax",
      "companies",
      "empty",
    ]);
    expect(includingEmpty[1]?.instruments).toEqual([]);
    expect(includingEmpty[2]?.instruments).toEqual([]);
  });

  it("places null and unknown family assignments in one final standalone group", () => {
    const instruments: Instrument[] = [
      { id: "companies-act", legalFamilyId: "companies", title: "Companies Act" },
      { id: "unknown-directive", legalFamilyId: "retired-family", title: "Legacy Directive" },
      { id: "standalone-rule", legalFamilyId: null, title: "Standalone Rule" },
      { id: "empty-id-rule", legalFamilyId: "", title: "Unassigned Rule" },
    ];

    const groups = groupLegalFamilyInstruments(families, instruments, {
      includeEmptyFamilies: true,
    });
    const standalone = groups.at(-1);

    expect(groups.map((group) => group.id)).toEqual([
      "income-tax",
      "companies",
      "empty",
      STANDALONE_INSTRUMENTS_GROUP_ID,
    ]);
    expect(standalone).toMatchObject({
      id: STANDALONE_INSTRUMENTS_GROUP_ID,
      family: null,
      familyId: null,
      isStandalone: true,
      title: STANDALONE_INSTRUMENTS_GROUP_TITLE,
    });
    expect(standalone?.instruments.map((instrument) => instrument.id)).toEqual([
      "unknown-directive",
      "standalone-rule",
      "empty-id-rule",
    ]);
  });
});
