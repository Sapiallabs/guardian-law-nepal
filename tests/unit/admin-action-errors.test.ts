import { describe, expect, it } from "vitest";

import { getAdminLawActionErrorMessage } from "@/modules/legal/admin-action-errors";

describe("administrative action error presentation", () => {
  it("renders fixed browser-safe text for known administrative errors", () => {
    expect(getAdminLawActionErrorMessage("chapter-update-failed")).toBe(
      "Chapter could not be updated.",
    );
    expect(
      getAdminLawActionErrorMessage("section-has-published-revision-history"),
    ).toBe("Section cannot be deleted because it has published revision history.");
    expect(getAdminLawActionErrorMessage("section-has-related-provision-links")).toBe(
      "Section cannot be deleted because it has related provision links.",
    );
  });

  it("never reflects raw query values into the browser", () => {
    const rawDatabaseError =
      "Failed query: insert into section_reorder_audit_events values ('secret')";

    const message = getAdminLawActionErrorMessage(rawDatabaseError);

    expect(message).toBe("The request could not be completed.");
    expect(message).not.toContain("section_reorder_audit_events");
    expect(message).not.toContain("secret");
  });
});
