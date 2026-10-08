"use client";

import { type ReactNode, useState } from "react";

export type SectionAdminPanel = {
  content: ReactNode;
  id: string;
  label: string;
};

export function toggleSectionAdminPanel(
  currentPanelId: string | null,
  panelId: string,
) {
  return currentPanelId === panelId ? null : panelId;
}

export function SectionAdminPanels({
  defaultOpenPanel,
  panels,
}: {
  defaultOpenPanel?: string;
  panels: SectionAdminPanel[];
}) {
  const [openPanelId, setOpenPanelId] = useState<string | null>(
    defaultOpenPanel ?? null,
  );

  const openPanel = panels.find((panel) => panel.id === openPanelId) ?? null;

  return (
    <section aria-label="Section administration panels" className="mt-5">
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {panels.map((panel) => {
          const isOpen = openPanel?.id === panel.id;
          const detailsId = `${panel.id}-details`;

          return (
            <button
              aria-controls={detailsId}
              aria-expanded={isOpen}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-md border bg-card px-3 py-2.5 text-left text-sm font-medium text-primary transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                isOpen ? "bg-muted" : ""
              }`}
              key={panel.id}
              onClick={() =>
                setOpenPanelId((currentPanelId) =>
                  toggleSectionAdminPanel(currentPanelId, panel.id),
                )
              }
              type="button"
            >
              <span>{panel.label}</span>
              <span
                aria-hidden="true"
                className={`text-muted-foreground transition-transform ${
                  isOpen ? "rotate-180" : ""
                }`}
              >
                ⌄
              </span>
            </button>
          );
        })}
      </div>

      {openPanel ? (
        <section
          aria-labelledby={`${openPanel.id}-heading`}
          className="mt-3 rounded-md border bg-card p-4 text-sm"
          id={`${openPanel.id}-details`}
        >
          <h3 className="font-semibold" id={`${openPanel.id}-heading`}>
            {openPanel.label}
          </h3>
          <div className="mt-3">{openPanel.content}</div>
        </section>
      ) : null}
    </section>
  );
}
