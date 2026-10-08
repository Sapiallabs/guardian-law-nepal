import { describe, expect, it } from "vitest";

import {
  getPermanentSectionDeletionAuthorizationError,
} from "@/modules/legal/content-deletion-policy";
import { ROLE_KEYS, rolePermissionKeys } from "@/modules/auth/rbac";

const superAdmin = {
  permissions: rolePermissionKeys[ROLE_KEYS.superAdmin],
  roles: [ROLE_KEYS.superAdmin],
};
const contentEditor = {
  permissions: rolePermissionKeys[ROLE_KEYS.contentEditor],
  roles: [ROLE_KEYS.contentEditor],
};

describe("permanent section deletion policy", () => {
  it("allows an authorized editor to remove a draft-only section", () => {
    expect(
      getPermanentSectionDeletionAuthorizationError({
        actor: contentEditor,
        hasPublishedHistory: false,
      }),
    ).toBeNull();
  });

  it("requires a Super Admin for sections with published history", () => {
    expect(
      getPermanentSectionDeletionAuthorizationError({
        actor: contentEditor,
        deletionReason: "Superseded",
        hasPublishedHistory: true,
        publishedDeletionConfirmation: "DELETE",
      }),
    ).toBe("section-published-delete-requires-super-admin");
  });

  it("requires a reason and exact confirmation before a Super Admin deletes published history", () => {
    expect(
      getPermanentSectionDeletionAuthorizationError({
        actor: superAdmin,
        hasPublishedHistory: true,
        publishedDeletionConfirmation: "DELETE",
      }),
    ).toBe("section-deletion-reason-required");
    expect(
      getPermanentSectionDeletionAuthorizationError({
        actor: superAdmin,
        deletionReason: "Superseded",
        hasPublishedHistory: true,
      }),
    ).toBe("section-published-deletion-confirmation-required");
    expect(
      getPermanentSectionDeletionAuthorizationError({
        actor: superAdmin,
        deletionReason: "Superseded",
        hasPublishedHistory: true,
        publishedDeletionConfirmation: "DELETE",
      }),
    ).toBeNull();
  });
});
