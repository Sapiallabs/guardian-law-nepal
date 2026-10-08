import { describe, expect, it } from "vitest";

import {
  deleteDraftActionClassName,
  publishDraftActionClassName,
  saveDraftActionClassName,
  sectionDraftActionBase,
} from "@/components/legal/draft-action-styles";

describe("section draft action styles", () => {
  it("uses one compact rounded button foundation for save, delete, and publish", () => {
    for (const className of [
      saveDraftActionClassName,
      deleteDraftActionClassName,
      publishDraftActionClassName,
    ]) {
      expect(className).toContain(sectionDraftActionBase);
      expect(className).toContain("h-10");
      expect(className).toContain("rounded-md");
      expect(className).toContain("px-4");
      expect(className).toContain("text-sm");
      expect(className).toContain("focus-visible:ring-2");
    }
  });

  it("keeps semantic navy, destructive, and success treatments distinct", () => {
    expect(saveDraftActionClassName).toContain("bg-primary");
    expect(deleteDraftActionClassName).toContain("bg-destructive/10");
    expect(deleteDraftActionClassName).toContain("hover:bg-destructive/20");
    expect(publishDraftActionClassName).toContain("bg-emerald-100");
    expect(publishDraftActionClassName).toContain("enabled:hover:bg-emerald-700");
  });
});
