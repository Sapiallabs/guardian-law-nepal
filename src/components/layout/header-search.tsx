"use client";

import { useId } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { cn } from "@/lib/utils";

import { getGlobalSearchHref } from "./navigation";

type HeaderSearchProps = {
  className?: string;
};

export function HeaderSearch({ className }: HeaderSearchProps) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchQuery = pathname === "/search" ? searchParams.get("q") ?? "" : "";
  const inputId = useId();

  return (
    <form
      aria-label="Search Guardian Learning Hub"
      action="/search"
      className={cn("relative", className)}
      method="get"
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        const query = formData.get("q");
        router.push(getGlobalSearchHref(typeof query === "string" ? query : ""));
      }}
      role="search"
    >
      <label className="sr-only" htmlFor={inputId}>
        Search Acts, sections, rules, and keywords
      </label>
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
        fill="none"
        viewBox="0 0 24 24"
      >
        <path
          d="m21 21-4.35-4.35m2.35-5.15a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z"
          stroke="currentColor"
          strokeLinecap="round"
          strokeWidth="1.8"
        />
      </svg>
      <input
        className="h-10 w-full rounded-md border bg-background py-2 pr-10 pl-9 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/30"
        defaultValue={searchQuery}
        id={inputId}
        name="q"
        placeholder="Search Acts, sections, rules, keywords..."
        type="search"
      />
      <button
        aria-label="Submit search"
        className="absolute top-1/2 right-1 flex size-8 -translate-y-1/2 items-center justify-center rounded text-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        type="submit"
      >
        <svg aria-hidden="true" className="size-4" fill="none" viewBox="0 0 24 24">
          <path
            d="m21 21-4.35-4.35m2.35-5.15a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.8"
          />
        </svg>
      </button>
    </form>
  );
}
