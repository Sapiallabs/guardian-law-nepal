import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  instrumentsForSearchFamily,
  SearchFilterForm,
  type SearchInstrumentOption,
} from "@/components/legal/search-filter-form";

const instruments: SearchInstrumentOption[] = [
  {
    familySlug: "companies-law",
    instrumentType: "ACT",
    slug: "companies-act-2063",
    title: "Companies Act 2063",
  },
  {
    familySlug: "companies-law",
    instrumentType: "REGULATION",
    slug: "companies-regulation-2064",
    title: "Companies Regulation 2064",
  },
  {
    familySlug: "income-tax",
    instrumentType: "ACT",
    slug: "income-tax-act-2058",
    title: "Income Tax Act 2058",
  },
  {
    familySlug: null,
    instrumentType: "RULE",
    slug: "standalone-rule",
    title: "Standalone Rule",
  },
];

describe("search filter form", () => {
  it("returns all published instrument options or only the selected family's options", () => {
    expect(instrumentsForSearchFamily(instruments, "")).toEqual(instruments);
    expect(instrumentsForSearchFamily(instruments, "companies-law")).toEqual([
      instruments[0],
      instruments[1],
    ]);
    expect(instrumentsForSearchFamily(instruments, "missing-family")).toEqual([]);
  });

  it("renders a labelled GET form with the current URL state selected", () => {
    const markup = renderToStaticMarkup(
      createElement(SearchFilterForm, {
        families: [
          { slug: "companies-law", title: "Companies Law" },
          { slug: "income-tax", title: "Income Tax" },
        ],
        instruments,
        keyword: "company registration",
        selectedFamilySlug: "companies-law",
        selectedInstrumentSlug: "companies-act-2063",
      }),
    );

    expect(markup).toMatch(/<form[^>]*action="\/search"/);
    expect(markup).toContain('method="get"');
    expect(markup).toContain("Keyword");
    expect(markup).toContain("Legal Family");
    expect(markup).toContain("Instrument");
    expect(markup).toContain('name="q"');
    expect(markup).toContain('name="family"');
    expect(markup).toContain('name="instrument"');
    expect(markup).toContain('value="company registration"');
    expect(markup).toMatch(/<option value="companies-law" selected="">Companies Law<\/option>/);
    expect(markup).toMatch(/<option value="companies-act-2063" selected="">Companies Act 2063 · ACT<\/option>/);
    expect(markup).toContain("All Legal Families");
    expect(markup).toContain("All Instruments");
  });
});
