import type { PermissionKey } from "@/modules/auth/rbac";

export type HeaderNavigationItem = {
  activePaths?: readonly string[];
  href: string;
  label: string;
  permission: PermissionKey;
};

export const headerNavigationItems: readonly HeaderNavigationItem[] = [
  { href: "/laws", label: "Library", permission: "law:read-published" },
  { href: "/search", label: "Search", permission: "law:read-published" },
  { href: "/dashboard", label: "Dashboard", permission: "law:read-published" },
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
) {
  return headerNavigationItems.filter((item) =>
    permissions.includes(item.permission),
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
