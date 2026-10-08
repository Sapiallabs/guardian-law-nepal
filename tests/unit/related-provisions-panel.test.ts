import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ApplyLinksPanel } from "@/components/legal/apply-links-panel";
import {
  RelatedProvisionsPanel,
  type RelatedProvision,
} from "@/components/legal/related-provisions-panel";
import { dedupeSectionLinkTargets } from "@/modules/legal/section-links";

const link: RelatedProvision = {
  link: {
    id: "link-1",
    linkText: "Registration procedure",
    editorDescription: "Read this companion rule.",
  },
  target: {
    id: "section-2",
    sectionNumber: "3",
    status: "PUBLISHED",
    title: "Registration",
  },
  targetLaw: {
    provisionLabel: "Rule",
    slug: "companies-regulation",
    title: "Companies Regulation 2064",
  },
};

describe("related provisions", () => {
  it("deduplicates historical reverse rows by the reader-facing target", () => {
    const rows = dedupeSectionLinkTargets([
      link,
      {
        ...link,
        link: { ...link.link, id: "legacy-reverse-link" },
      },
      {
        ...link,
        link: { ...link.link, id: "link-2" },
        target: { ...link.target, id: "section-3", sectionNumber: "4" },
      },
    ]);

    expect(rows.map((row) => row.link.id)).toEqual(["link-1", "link-2"]);
  });

  it("renders compact reader rows without exposing relationship metadata", () => {
    const populated = renderToStaticMarkup(
      createElement(RelatedProvisionsPanel, { links: [link] }),
    );
    const empty = renderToStaticMarkup(
      createElement(RelatedProvisionsPanel, { links: [] }),
    );

    expect(populated).toContain("Related provisions");
    expect(populated).toContain("Companies Regulation 2064");
    expect(populated).toContain("Rule 3 — Registration");
    expect(populated).toContain("Open →");
    expect(populated).toContain("divide-y");
    expect(populated).toContain(
      'href="/laws/companies-regulation/sections/section-2"',
    );
    expect(populated).not.toContain("See also");
    expect(populated).not.toContain("Registration procedure");
    expect(populated).not.toContain("Read this companion rule.");
    expect(populated).not.toContain("Related links connected to this section.");
    expect(empty).toContain("No related provisions for this section.");
  });

  it("keeps the Apply links editor compact and exposes no obsolete controls", () => {
    const markup = renderToStaticMarkup(
      createElement(ApplyLinksPanel, {
        createAction: "/admin/laws/law-1/apply",
        editLinkId: "link-1",
        lawId: "law-1",
        links: [link],
        removeAction: "/admin/laws/law-1/remove",
        sectionId: "section-1",
        targets: [
          {
            law: { title: "Companies Regulation 2064" },
            section: {
              id: "section-2",
              sectionNumber: "3",
              title: "Registration",
            },
          },
        ],
        updateAction: "/admin/laws/law-1/update",
      }),
    );

    expect(markup).toContain("Apply links");
    expect(markup).toContain("<details");
    expect(markup).not.toContain("<details open");
    expect(markup).toContain("Connect this provision");
    expect(markup).toContain("+ Apply link");
    expect(markup).toContain("Applied links (1)");
    expect(markup).toContain("Save changes");
    expect(markup).toContain("Cancel");
    expect(markup).toContain("Remove");
    expect(markup).not.toContain("Relationship");
    expect(markup).not.toContain("Display order");
    expect(markup).not.toContain("Prescribed by");
  });
});
