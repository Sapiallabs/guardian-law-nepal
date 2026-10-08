import { describe, expect, it } from "vitest";

import { PERMISSION_KEYS, ROLE_KEYS, rolePermissionKeys } from "@/modules/auth/rbac";
import {
  INSTRUMENT_DELETION_ERROR_CODES,
  getInstrumentDeletionAuthorizationError,
} from "@/modules/legal/instrument-deletion-policy";

const draftOnly = {
  instrumentStatus: "DRAFT",
  sections: [{ status: "DRAFT", currentPublishedRevisionId: null }],
  revisionStatuses: ["DRAFT"],
  amendmentStatuses: ["DRAFT"],
  editorNoteStatuses: ["DRAFT"],
};

const published = {
  ...draftOnly,
  instrumentStatus: "PUBLISHED",
};

const actor = (role: keyof typeof rolePermissionKeys) => ({
  roles: [role],
  permissions: rolePermissionKeys[role],
});

describe("legal-instrument deletion authorization", () => {
  it("allows a Content Editor to delete a draft", () => {
    expect(
      getInstrumentDeletionAuthorizationError({
        ...draftOnly,
        actor: actor(ROLE_KEYS.contentEditor),
      }),
    ).toBeNull();
  });

  it("rejects a Content Editor's direct attempt to delete published content", () => {
    expect(
      getInstrumentDeletionAuthorizationError({
        ...published,
        actor: actor(ROLE_KEYS.contentEditor),
        // A forged form value does not bypass the Super Admin requirement.
        publishedDeletionConfirmation: "DELETE",
      }),
    ).toBe(
      INSTRUMENT_DELETION_ERROR_CODES.publishedDeleteRequiresSuperAdmin,
    );
  });

  it("allows a Super Admin to delete a draft", () => {
    expect(
      getInstrumentDeletionAuthorizationError({
        ...draftOnly,
        actor: actor(ROLE_KEYS.superAdmin),
      }),
    ).toBeNull();
  });

  it("allows a Super Admin to delete published content only after explicit confirmation", () => {
    expect(
      getInstrumentDeletionAuthorizationError({
        ...published,
        actor: actor(ROLE_KEYS.superAdmin),
      }),
    ).toBe(INSTRUMENT_DELETION_ERROR_CODES.publishedConfirmationRequired);
    expect(
      getInstrumentDeletionAuthorizationError({
        ...published,
        actor: actor(ROLE_KEYS.superAdmin),
        publishedDeletionConfirmation: "DELETE",
      }),
    ).toBeNull();
  });

  it("rejects General Users for both draft and published direct action attempts", () => {
    const generalActor = actor(ROLE_KEYS.generalUser);
    expect(
      getInstrumentDeletionAuthorizationError({
        ...draftOnly,
        actor: generalActor,
      }),
    ).toBe(INSTRUMENT_DELETION_ERROR_CODES.notAuthorized);
    expect(
      getInstrumentDeletionAuthorizationError({
        ...published,
        actor: generalActor,
        publishedDeletionConfirmation: "DELETE",
      }),
    ).toBe(INSTRUMENT_DELETION_ERROR_CODES.notAuthorized);
  });

  it("requires the laws:manage permission even if a caller supplies a role label", () => {
    expect(
      getInstrumentDeletionAuthorizationError({
        ...draftOnly,
        actor: { roles: [ROLE_KEYS.contentEditor], permissions: [] },
      }),
    ).toBe(INSTRUMENT_DELETION_ERROR_CODES.notAuthorized);
    expect(
      rolePermissionKeys[ROLE_KEYS.contentEditor],
    ).toContain(PERMISSION_KEYS.manageLaws);
  });
});
