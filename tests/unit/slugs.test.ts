import { describe, expect, it } from "vitest";

import {
  assertSlugIsAvailable,
  changeAutoSlugTitle,
  createAutoSlugState,
  createUrlSlug,
  overrideAutoSlug,
  publishedSlugChangeNeedsConfirmation,
  resetAutoSlug,
} from "@/modules/legal/slugs";

describe("legal URL slug workflow", () => {
  it("generates a family slug from its title", () => {
    expect(createAutoSlugState("Companies Act").slug).toBe("companies-act");
  });

  it("normalizes case, whitespace, repeated separators, and special characters", () => {
    expect(createUrlSlug("  Companies  Act — 2063!!  ")).toBe(
      "companies-act-2063",
    );
    expect(createUrlSlug("Rules___for   Companies")).toBe(
      "rules-for-companies",
    );
  });

  it("updates an automatically generated instrument slug when its title changes", () => {
    const initial = createAutoSlugState("Companies Act 2063");
    expect(changeAutoSlugTitle(initial, "Companies Regulation 2063").slug).toBe(
      "companies-regulation-2063",
    );
  });

  it("retains a manual slug override until it is reset", () => {
    const overridden = overrideAutoSlug(
      createAutoSlugState("Companies Act"),
      "company-law",
    );
    expect(changeAutoSlugTitle(overridden, "Companies Act 2063").slug).toBe(
      "company-law",
    );
    expect(resetAutoSlug(overridden).slug).toBe("companies-act");
  });

  it("rejects a duplicate slug before persistence", () => {
    expect(() => assertSlugIsAvailable(false, "legal family")).toThrow(
      "already exists",
    );
  });

  it("requires a warning only for an actual published URL change", () => {
    expect(
      publishedSlugChangeNeedsConfirmation(
        true,
        "companies-act",
        "company-law",
      ),
    ).toBe(true);
    expect(
      publishedSlugChangeNeedsConfirmation(
        false,
        "companies-act",
        "company-law",
      ),
    ).toBe(false);
  });
});
