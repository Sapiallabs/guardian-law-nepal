import { describe, expect, it } from "vitest";

import {
  getGlobalSearchHref,
  getVisibleHeaderNavigationItems,
  headerNavigationItems,
  isHeaderNavigationItemActive,
} from "@/components/layout/navigation";
import { PERMISSION_KEYS, rolePermissionKeys, ROLE_KEYS } from "@/modules/auth/rbac";

describe("header navigation", () => {
  it("keeps Legal Families out of the global navigation", () => {
    expect(headerNavigationItems.map((item) => item.label)).not.toContain("Legal Families");
    expect(headerNavigationItems.map((item) => item.href)).not.toContain("/admin/families");
  });

  it("removes duplicate Search navigation and only shows private Community activity to signed-in users", () => {
    expect(
      getVisibleHeaderNavigationItems(
        rolePermissionKeys[ROLE_KEYS.generalUser],
        true,
      ).map(
        (item) => item.label,
      ),
    ).toEqual(["Library", "Community", "My Community"]);

    expect(
      getVisibleHeaderNavigationItems([
        PERMISSION_KEYS.manageUsers,
        PERMISSION_KEYS.manageRoles,
      ]).map((item) => item.label),
    ).toEqual(["Library", "Community", "Users", "Roles"]);

    expect(headerNavigationItems.map((item) => item.label)).not.toContain("Search");
    expect(headerNavigationItems.map((item) => item.href)).not.toContain("/dashboard");
  });

  it("marks current and descendant routes active, including hidden content administration", () => {
    const library = headerNavigationItems.find((item) => item.href === "/laws");
    const drafting = headerNavigationItems.find((item) => item.href === "/admin/laws");

    expect(library).toBeDefined();
    expect(drafting).toBeDefined();
    expect(isHeaderNavigationItemActive("/laws/labour-act", library!)).toBe(true);
    expect(isHeaderNavigationItemActive("/admin/laws/example", drafting!)).toBe(true);
    expect(isHeaderNavigationItemActive("/admin/families", drafting!)).toBe(true);
    expect(isHeaderNavigationItemActive("/my-community", drafting!)).toBe(false);
  });

  it("creates a safe search URL and omits an empty query", () => {
    expect(getGlobalSearchHref(" Labour & Employment ")).toBe(
      "/search?q=Labour%20%26%20Employment",
    );
    expect(getGlobalSearchHref("   ")).toBe("/search");
  });
});
