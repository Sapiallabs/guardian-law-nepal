import Link from "next/link";

export type CommunityCitationView = {
  documentReferenceSnapshot: string | null;
  documentTitleSnapshot: string | null;
  href: string | null;
  id: string;
  instrumentTitleSnapshot: string;
  isHistorical: boolean;
  kind: string;
  lawSlugSnapshot: string | null;
  sectionId: string | null;
  sectionNumberSnapshot: string | null;
  sectionRevisionId: string | null;
  sectionTitleSnapshot: string | null;
};

export function communityCitationLabel(citation: CommunityCitationView) {
  if (citation.kind !== "SECTION") {
    return `${citation.documentTitleSnapshot || citation.instrumentTitleSnapshot}${
      citation.documentReferenceSnapshot ? `, ${citation.documentReferenceSnapshot}` : ""
    }`;
  }
  return `${citation.instrumentTitleSnapshot}, ${
    citation.sectionNumberSnapshot ? `Section ${citation.sectionNumberSnapshot}` : "historical provision"
  }${citation.sectionTitleSnapshot ? ` — ${citation.sectionTitleSnapshot}` : ""}`;
}

function CitationMarker({ citation, number }: { citation: CommunityCitationView; number: number }) {
  const label = communityCitationLabel(citation);
  const markerClass = "inline-flex min-h-7 items-center rounded border border-primary/30 px-1.5 text-xs font-semibold text-primary transition-colors hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
  if (!citation.href) {
    return (
      <span
        aria-label={`Citation ${number}: ${label}. This source is no longer available in the public reader.`}
        className="inline-flex min-h-7 items-center rounded border border-muted-foreground/30 px-1.5 text-xs font-semibold text-muted-foreground"
        title={`${label} — unavailable in the public reader`}
      >
        [{number}]
      </span>
    );
  }
  return (
    <Link
      aria-label={`Open citation ${number}: ${label}${citation.isHistorical ? ", historical version" : ""}`}
      className={markerClass}
      href={citation.href}
      title={label}
    >
      [{number}]
    </Link>
  );
}

/** Compact inline links for cards and replies. Every available marker goes
 * straight to the canonical Legal Library reader route. */
export function CommunityCitationMarkers({ citations }: { citations: readonly CommunityCitationView[] }) {
  if (!citations.length) return null;
  return (
    <span className="inline-flex flex-wrap gap-1" aria-label={`${citations.length} legal citations`}>
      {citations.map((citation, index) => (
        <CitationMarker citation={citation} key={citation.id} number={index + 1} />
      ))}
    </span>
  );
}

/** The primary detail-page citation area. It uses descriptive links rather
 * than hiding legal navigation behind a popover. */
export function CommunityCitationFooter({
  citations,
  compact = false,
}: {
  citations: readonly CommunityCitationView[];
  compact?: boolean;
}) {
  return (
    <details className={compact ? "relative" : "mt-5 rounded-lg border border-amber-200 bg-amber-50/40 p-3"}>
      <summary className={`cursor-pointer list-none font-semibold text-amber-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden ${compact ? "rounded-full border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm" : "text-sm"}`}>Legal Sources <span className="ml-1 rounded-full bg-amber-100 px-1.5 py-0.5 text-xs">{citations.length}</span></summary>
      <section aria-label="Legal sources" className={compact ? "absolute left-0 z-20 mt-2 w-[min(32rem,calc(100vw-3rem))] rounded-lg border border-amber-200 bg-card p-3 shadow-lg" : ""}>
      <ol className="mt-3 space-y-2 text-sm">
        {citations.length ? null : <li className="text-muted-foreground">No legal sources cited.</li>}
        {citations.map((citation, index) => {
          const label = communityCitationLabel(citation);
          return (
            <li className="flex items-start gap-2" key={citation.id}>
              <span aria-hidden="true" className="shrink-0 font-semibold text-primary">[{index + 1}]</span>
              {citation.href ? (
                <Link className="text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" href={citation.href}>
                  {label}{citation.isHistorical ? <span className="ml-1 text-xs text-muted-foreground">(historical text)</span> : null}
                </Link>
              ) : (
                <span className="text-muted-foreground">
                  {label} <span className="text-xs">(no longer available in the public reader)</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      </section>
    </details>
  );
}
