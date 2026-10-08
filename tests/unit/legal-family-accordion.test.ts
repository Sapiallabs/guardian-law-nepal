import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  LegalFamilyAccordion,
  LegalFamilyAccordionItem,
} from "@/components/legal/legal-family-accordion";

describe("legal family accordion", () => {
  it("renders the family trigger, count, accessible disclosure state, and panel content", () => {
    const markup = renderToStaticMarkup(
      createElement(
        LegalFamilyAccordion,
        { defaultOpenValue: "income-tax" },
        createElement(
          LegalFamilyAccordionItem,
          {
            instrumentCount: 2,
            title: "Income Tax",
            value: "income-tax",
          },
          createElement("p", null, "Income Tax Act, 2058"),
        ),
      ),
    );

    expect(markup).toContain("<button");
    expect(markup).toContain("Income Tax");
    expect(markup).toContain("2 instruments");
    expect(markup).toContain("Income Tax Act, 2058");
    expect(markup).toMatch(/aria-expanded="true"/);
    expect(markup).toMatch(/aria-controls="[^"]+"/);
  });
});
