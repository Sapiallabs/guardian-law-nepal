"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

type HeaderNavigationProps = {
  permissions: string[];
};

const items = [
  { href: "/laws", label: "Library", permission: "law:read-published" },
  { href: "/search", label: "Search", permission: "law:read-published" },
  { href: "/dashboard", label: "Dashboard", permission: "law:read-published" },
  { href: "/admin/users", label: "Users", permission: "users:manage" },
  { href: "/admin/roles", label: "Roles", permission: "roles:manage" },
  { href: "/admin/laws", label: "Start Drafting", permission: "laws:manage" },
  { href: "/admin/families", label: "Legal Families", permission: "laws:manage" },
] as const;

export function HeaderNavigation({ permissions }: HeaderNavigationProps) {
  const pathname = usePathname();

  return items
    .filter((item) => permissions.includes(item.permission))
    .map((item) => {
      const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
      return (
        <Link
          aria-current={active ? "page" : undefined}
          className={`rounded-md px-2 py-1 font-medium transition-colors ${active ? "bg-primary text-primary-foreground" : "text-primary hover:bg-muted"}`}
          href={item.href}
          key={item.href}
        >
          {item.label}
        </Link>
      );
    });
}
