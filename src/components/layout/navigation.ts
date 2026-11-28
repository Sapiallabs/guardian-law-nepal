import type { PermissionKey } from "@/modules/auth/rbac";

export type HeaderNavigationItem = {
  activePaths?: readonly string[];
  href: string;
  label: string;
  permission?: PermissionKey;
  requiresAuthentication?: boolean;
};

export const headerNavigationItems: readonly HeaderNavigationItem[] = [
  { href: "/laws", label: "Library" },
  { href: "/community", label: "Community" },
  { href: "/my-community", label: "My Community", requiresAuthentication: true },
  { href: "/admin/users", label: "Users", permission: "users:manage" },
  { href: "/admin/roles", label: "Roles", permission: "roles:manage" },
  {
    activePaths: ["/admin/laws", "/admin/families"],
    href: "/admin/laws",
    label: "Start Drafting",
    permission: "laws:manage",
  },
];

export function getVisibleHeaderNavigationItems(
  permissions: readonly string[],
  isAuthenticated = false,
) {
  return headerNavigationItems.filter((item) =>
    (!item.requiresAuthentication || isAuthenticated) &&
    (!item.permission || permissions.includes(item.permission)),
  );
}

export function isHeaderNavigationItemActive(
  pathname: string,
  item: HeaderNavigationItem,
) {
  return (item.activePaths ?? [item.href]).some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );
}

export function getGlobalSearchHref(query: string) {
  const normalizedQuery = query.trim();
  return normalizedQuery
    ? `/search?q=${encodeURIComponent(normalizedQuery)}`
    : "/search";
}
