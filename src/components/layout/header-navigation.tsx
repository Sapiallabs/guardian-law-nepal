"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

import {
  getVisibleHeaderNavigationItems,
  isHeaderNavigationItemActive,
} from "./navigation";

type HeaderNavigationProps = {
  className?: string;
  isAuthenticated: boolean;
  linkClassName?: string;
  permissions: string[];
};

export function HeaderNavigation({
  className,
  isAuthenticated,
  linkClassName,
  permissions,
}: HeaderNavigationProps) {
  const pathname = usePathname();

  return (
    <nav aria-label="Primary navigation" className={cn("flex items-center gap-1", className)}>
      {getVisibleHeaderNavigationItems(permissions, isAuthenticated).map((item) => {
        const active = isHeaderNavigationItemActive(pathname, item);
        return (
        <Link
          aria-current={active ? "page" : undefined}
          className={cn(
            "inline-flex items-center rounded-md px-2.5 py-2 text-sm font-medium transition-colors",
            active
              ? "bg-primary text-primary-foreground"
              : "text-primary hover:bg-muted",
            linkClassName,
          )}
          href={item.href}
          key={item.href}
        >
          {item.label}
        </Link>
      );
      })}
    </nav>
  );
}
