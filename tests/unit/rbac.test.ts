import { describe, expect, it } from "vitest";
import { PERMISSION_KEYS, ROLE_KEYS, accessStatus, hasPermission, rolePermissionKeys } from "@/modules/auth/rbac";

describe("role permissions", () => {
  it("grants only Super Admins user-management permission", () => {
    expect(hasPermission(rolePermissionKeys[ROLE_KEYS.superAdmin], PERMISSION_KEYS.manageUsers)).toBe(true);
    expect(hasPermission(rolePermissionKeys[ROLE_KEYS.contentEditor], PERMISSION_KEYS.manageUsers)).toBe(false);
    expect(hasPermission(rolePermissionKeys[ROLE_KEYS.generalUser], PERMISSION_KEYS.manageUsers)).toBe(false);
  });

  it("keeps future content access separate from user administration", () => {
    expect(hasPermission(rolePermissionKeys[ROLE_KEYS.contentEditor], PERMISSION_KEYS.manageContent)).toBe(true);
    expect(hasPermission(rolePermissionKeys[ROLE_KEYS.generalUser], PERMISSION_KEYS.manageContent)).toBe(false);
  });

  it("allows the approved editorial roles, but never General Users, to publish", () => {
    expect(hasPermission(rolePermissionKeys[ROLE_KEYS.superAdmin], PERMISSION_KEYS.publishLaws)).toBe(true);
    expect(hasPermission(rolePermissionKeys[ROLE_KEYS.contentEditor], PERMISSION_KEYS.publishLaws)).toBe(true);
    expect(hasPermission(rolePermissionKeys[ROLE_KEYS.generalUser], PERMISSION_KEYS.publishLaws)).toBe(false);
  });

  it("allows authorized editors to manage unpublished drafts, but not General Users", () => {
    expect(
      hasPermission(
        rolePermissionKeys[ROLE_KEYS.superAdmin],
        PERMISSION_KEYS.manageLaws,
      ),
    ).toBe(true);
    expect(
      hasPermission(
        rolePermissionKeys[ROLE_KEYS.contentEditor],
        PERMISSION_KEYS.manageLaws,
      ),
    ).toBe(true);
    expect(
      hasPermission(
        rolePermissionKeys[ROLE_KEYS.generalUser],
        PERMISSION_KEYS.manageLaws,
      ),
    ).toBe(false);
  });

  it("rejects unauthenticated and General Users before a section reposition action", () => {
    expect(accessStatus(null, PERMISSION_KEYS.manageLaws)).toBe(
      "unauthenticated",
    );
    expect(
      accessStatus(
        { permissions: rolePermissionKeys[ROLE_KEYS.generalUser] },
        PERMISSION_KEYS.manageLaws,
      ),
    ).toBe("forbidden");
    expect(
      accessStatus(
        { permissions: rolePermissionKeys[ROLE_KEYS.contentEditor] },
        PERMISSION_KEYS.manageLaws,
      ),
    ).toBe("authorized");
    expect(
      accessStatus(
        { permissions: rolePermissionKeys[ROLE_KEYS.superAdmin] },
        PERMISSION_KEYS.manageLaws,
      ),
    ).toBe("authorized");
  });

  it("enforces unauthenticated, General User, Content Editor, and Super Admin boundaries", () => {
    expect(accessStatus(null, PERMISSION_KEYS.manageUsers)).toBe("unauthenticated");
    expect(accessStatus({ permissions: rolePermissionKeys[ROLE_KEYS.generalUser] }, PERMISSION_KEYS.manageUsers)).toBe("forbidden");
    expect(accessStatus({ permissions: rolePermissionKeys[ROLE_KEYS.contentEditor] }, PERMISSION_KEYS.manageUsers)).toBe("forbidden");
    expect(accessStatus({ permissions: rolePermissionKeys[ROLE_KEYS.superAdmin] }, PERMISSION_KEYS.manageUsers)).toBe("authorized");
  });
});
