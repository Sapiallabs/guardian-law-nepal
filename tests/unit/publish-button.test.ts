import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { PublishButton } from "@/components/legal/publish-button";

describe("PublishButton", () => {
  it("uses a clear publish label and accessible success styling", () => {
    const markup = renderToStaticMarkup(createElement(PublishButton));

    expect(markup).toContain('aria-label="Publish"');
    expect(markup).toContain(">Publish</button>");
    expect(markup).not.toContain(">Edit</button>");
    expect(markup).toContain("border-emerald-300");
    expect(markup).toContain("bg-emerald-100");
    expect(markup).toContain("enabled:hover:bg-emerald-700");
    expect(markup).toContain("focus-visible:ring-emerald-700");
    expect(markup).toContain("disabled:bg-muted");
  });
});
