import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import {
  SectionAdminPanels,
  toggleSectionAdminPanel,
} from "@/components/legal/section-admin-panels";

describe("section administration panels", () => {
  it("keeps at most one detail panel open and collapses the active control", () => {
    expect(toggleSectionAdminPanel(null, "apply-links")).toBe("apply-links");
    expect(
      toggleSectionAdminPanel("apply-links", "editor-notes"),
    ).toBe("editor-notes");
    expect(toggleSectionAdminPanel("editor-notes", "editor-notes")).toBeNull();
  });

  it("renders a compact, collapsed three-control row without inline detail content", () => {
    const markup = renderToStaticMarkup(
      createElement(SectionAdminPanels, {
        panels: [
          {
            content: createElement("p", null, "Revision detail"),
            id: "revision-history",
            label: "Revision History",
          },
          {
            content: createElement("p", null, "Link detail"),
            id: "apply-links",
            label: "Apply links",
          },
          {
            content: createElement("p", null, "Note detail"),
            id: "editor-notes",
            label: "Editor’s Notes",
          },
        ],
      }),
    );

    expect(markup).toContain("Revision History");
    expect(markup).toContain("Apply links");
    expect(markup).toContain("Editor’s Notes");
    expect(markup).toContain("xl:grid-cols-3");
    expect(markup.match(/aria-expanded="false"/g)).toHaveLength(3);
    expect(markup).not.toContain("Revision detail");
    expect(markup).not.toContain("Link detail");
    expect(markup).not.toContain("Note detail");
  });
});
