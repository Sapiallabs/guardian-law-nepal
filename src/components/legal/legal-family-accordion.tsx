"use client";

import { Accordion } from "@base-ui/react/accordion";
import type { ReactNode } from "react";

type LegalFamilyAccordionProps = {
  children?: ReactNode;
  defaultOpenValue?: string;
};

type LegalFamilyAccordionItemProps = {
  children?: ReactNode;
  description?: ReactNode;
  instrumentCount: number;
  title: ReactNode;
  value: string;
};

export function LegalFamilyAccordion({
  children,
  defaultOpenValue,
}: LegalFamilyAccordionProps) {
  return (
    <Accordion.Root
      className="space-y-4"
      defaultValue={defaultOpenValue ? [defaultOpenValue] : []}
      multiple
    >
      {children}
    </Accordion.Root>
  );
}

export function LegalFamilyAccordionItem({
  children,
  description,
  instrumentCount,
  title,
  value,
}: LegalFamilyAccordionItemProps) {
  const countLabel = `${instrumentCount} ${instrumentCount === 1 ? "instrument" : "instruments"}`;

  return (
    <Accordion.Item className="overflow-hidden rounded-xl border bg-card" value={value}>
      <Accordion.Header render={<h2 />}>
        <Accordion.Trigger className="group flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-muted focus-visible:relative focus-visible:z-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <span className="min-w-0">
            <span className="block truncate font-semibold">{title}</span>
            {description ? (
              <span className="mt-1 block text-sm font-normal text-muted-foreground">
                {description}
              </span>
            ) : null}
          </span>
          <span className="flex shrink-0 items-center gap-3">
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">
              {countLabel}
            </span>
            <svg
              aria-hidden="true"
              className="size-4 text-primary transition-transform duration-150 group-data-panel-open:rotate-180"
              fill="none"
              viewBox="0 0 24 24"
            >
              <path
                d="m6 9 6 6 6-6"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
              />
            </svg>
          </span>
        </Accordion.Trigger>
      </Accordion.Header>
      <Accordion.Panel className="h-[var(--accordion-panel-height)] overflow-hidden transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0">
        <div className="border-t">{children}</div>
      </Accordion.Panel>
    </Accordion.Item>
  );
}
