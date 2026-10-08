import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ReaderContent } from "@/components/legal/reader-content";
import {
  citationTargetId,
  collectAmendmentCitations,
} from "@/modules/legal/citations";
import { publicationValidationError } from "@/modules/legal/publication";
import { extractPlainText } from "@/modules/legal/rich-text";

const firstId = "cit_11111111-1111-4111-8111-111111111111";
const secondId = "cit_22222222-2222-4222-8222-222222222222";
const insertedId = "cit_33333333-3333-4333-8333-333333333333";

function citation(citationId: string, description: string) {
  return {
    type: "amendmentCitation",
    attrs: { citationId, description },
  };
}

function documentWithCitations(...citations: ReturnType<typeof citation>[]) {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Provision " },
          ...citations,
          { type: "text", text: " applies." },
        ],
      },
    ],
  };
}

describe("structured amendment citations", () => {
  it("numbers citations from document order and preserves the original UID when a citation moves", () => {
    const original = documentWithCitations(
      citation(firstId, "First amendment."),
      citation(secondId, "Second amendment."),
    );
    const afterInsertion = documentWithCitations(
      citation(firstId, "First amendment."),
      citation(insertedId, "Inserted amendment."),
      citation(secondId, "Second amendment."),
    );

    expect(collectAmendmentCitations(original)).toEqual([
      { citationId: firstId, description: "First amendment.", number: 1 },
      { citationId: secondId, description: "Second amendment.", number: 2 },
    ]);
    expect(collectAmendmentCitations(afterInsertion)).toEqual([
      { citationId: firstId, description: "First amendment.", number: 1 },
      { citationId: insertedId, description: "Inserted amendment.", number: 2 },
      { citationId: secondId, description: "Second amendment.", number: 3 },
    ]);
  });

  it("renumbers after deletion without changing surviving citation descriptions", () => {
    const beforeDeletion = documentWithCitations(
      citation(firstId, "First amendment."),
      citation(insertedId, "Deleted amendment."),
      citation(secondId, "Second amendment."),
    );
    const afterDeletion = documentWithCitations(
      citation(firstId, "First amendment."),
      citation(secondId, "Second amendment."),
    );

    expect(collectAmendmentCitations(beforeDeletion)[2]).toEqual({
      citationId: secondId,
      description: "Second amendment.",
      number: 3,
    });
    expect(collectAmendmentCitations(afterDeletion)).toEqual([
      { citationId: firstId, description: "First amendment.", number: 1 },
      { citationId: secondId, description: "Second amendment.", number: 2 },
    ]);
  });

  it("uses section scope as part of every footnote target", () => {
    expect(citationTargetId("section-1", firstId)).not.toBe(
      citationTargetId("section-10", firstId),
    );
  });

  it("renders semantic superscript markers linked to their section-specific footnotes", () => {
    const content = documentWithCitations(
      citation(firstId, "First amendment."),
      citation(secondId, "Second amendment."),
    );
    const markup = renderToStaticMarkup(
      createElement(ReaderContent, {
        annotations: [],
        content,
        sectionId: "section-1",
      }),
    );

    expect(markup).toContain(">1</sup>");
    expect(markup).toContain('data-structured-citation="true"');
    expect(markup).toContain("text-[0.72em]");
    expect(markup).toContain(`href="#${citationTargetId("section-1", firstId)}"`);
    expect(markup).toContain(`id="${citationTargetId("section-1", firstId)}"`);
    expect(markup).toContain("Citations");
    expect(markup).not.toContain("Amendment Citations");
    expect(markup).toContain("First amendment.");
  });

  it("does not render an empty citation area", () => {
    const markup = renderToStaticMarkup(
      createElement(ReaderContent, {
        annotations: [],
        content: documentWithCitations(),
        sectionId: "section-1",
      }),
    );

    expect(markup).not.toContain("Citations");
  });

  it("renders ordinary TipTap superscript marks in both prose and table cells", () => {
    const content = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "x" },
            { type: "text", text: "2", marks: [{ type: "superscript" }] },
          ],
        },
        {
          type: "table",
          content: [
            {
              type: "tableRow",
              content: [
                {
                  type: "tableCell",
                  content: [
                    {
                      type: "paragraph",
                      content: [
                        { type: "text", text: "m" },
                        { type: "text", text: "2", marks: [{ type: "superscript" }] },
                      ],
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    const markup = renderToStaticMarkup(
      createElement(ReaderContent, { annotations: [], content, sectionId: "section-1" }),
    );

    expect(markup).toContain("x<sup>2</sup>");
    expect(markup).toContain("m<sup>2</sup>");
  });

  it("keeps descriptions searchable through the existing content-text projection", () => {
    const content = documentWithCitations(
      citation(firstId, "Words substituted by the First Amendment Act."),
    );

    expect(extractPlainText(content)).toContain(
      "Words substituted by the First Amendment Act.",
    );
  });

  it("blocks publication when citation data is incomplete or duplicated", () => {
    const missingDescription = documentWithCitations(citation(firstId, ""));
    const duplicateId = documentWithCitations(
      citation(firstId, "First amendment."),
      citation(firstId, "Duplicate amendment."),
    );
    const candidate = {
      sectionId: "section-1",
      revisionSectionId: "section-1",
      status: "DRAFT",
      contentText: "Provision",
    };

    expect(
      publicationValidationError({ ...candidate, contentJson: missingDescription }),
    ).toBe("Citation 1 does not have a valid amendment citation description.");
    expect(
      publicationValidationError({ ...candidate, contentJson: duplicateId }),
    ).toBe("Citation 2 has a duplicate amendment citation identity.");
  });
});
