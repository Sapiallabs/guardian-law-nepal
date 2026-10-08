import { describe, expect, it } from "vitest";
import {
  getUserDeletionErrorCode,
  hasSuperAdminRole,
} from "@/modules/auth/user-deletion-policy";
import { ROLE_KEYS } from "@/modules/auth/rbac";

const eligibleDeletion = {
  actorId: "super-admin-id",
  actorRoles: [ROLE_KEYS.superAdmin],
  targetId: "target-id",
  targetIsSuperAdmin: false,
  superAdminCount: 1,
  hasDependentRecords: false,
};

describe("managed-user deletion policy", () => {
  it("recognizes only the data-derived Super Admin role", () => {
    expect(hasSuperAdminRole([ROLE_KEYS.superAdmin])).toBe(true);
    expect(hasSuperAdminRole([ROLE_KEYS.contentEditor])).toBe(false);
    expect(hasSuperAdminRole([ROLE_KEYS.generalUser])).toBe(false);
  });

  it("allows a Super Admin to delete an eligible different user", () => {
    expect(getUserDeletionErrorCode(eligibleDeletion)).toBeNull();
  });

  it("rejects non-Super Admin callers", () => {
    expect(getUserDeletionErrorCode({
      ...eligibleDeletion,
      actorRoles: [ROLE_KEYS.contentEditor],
    })).toBe("not-super-admin");
    expect(getUserDeletionErrorCode({
      ...eligibleDeletion,
      actorRoles: [ROLE_KEYS.generalUser],
    })).toBe("not-super-admin");
  });

  it("rejects self-deletion and deletion of the last Super Admin", () => {
    expect(getUserDeletionErrorCode({
      ...eligibleDeletion,
      targetId: eligibleDeletion.actorId,
    })).toBe("self-delete");
    expect(getUserDeletionErrorCode({
      ...eligibleDeletion,
      targetIsSuperAdmin: true,
      superAdminCount: 1,
    })).toBe("last-super-admin");
  });

  it("rejects accounts with records that must be retained", () => {
    expect(getUserDeletionErrorCode({
      ...eligibleDeletion,
      hasDependentRecords: true,
    })).toBe("user-has-records");
  });
});
