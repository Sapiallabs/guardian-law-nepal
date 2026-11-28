import { describe, expect, it } from "vitest";

import { getVisibleHeaderNavigationItems } from "@/components/layout/navigation";
import { PERMISSION_KEYS } from "@/modules/auth/rbac";

describe("Community navigation", () => {
  it("exposes public legal and Community navigation without a session", () => {
    expect(getVisibleHeaderNavigationItems([]).map((item) => item.href)).toEqual([
      "/laws",
      "/community",
    ]);
    expect(getVisibleHeaderNavigationItems([], true).map((item) => item.href)).toContain(
      "/my-community",
    );
  });

  it("keeps administrative navigation behind its existing permissions", () => {
    const visible = getVisibleHeaderNavigationItems([PERMISSION_KEYS.moderateCommunity]);
    expect(visible.some((item) => item.href === "/admin/users")).toBe(false);
    expect(visible.some((item) => item.href === "/community")).toBe(true);
  });
});
