"use client";

type ReaderSearchContextBarProps = {
  activeMatchIndex: number | null;
  clearSearchHref?: string;
  onClear: () => void;
  onNext: () => void;
  onPrevious: () => void;
  query: string;
  totalMatches: number;
};

/** Compact, temporary reader context with accessible in-section navigation. */
export function ReaderSearchContextBar({
  activeMatchIndex,
  clearSearchHref,
  onClear,
  onNext,
  onPrevious,
  query,
  totalMatches,
}: ReaderSearchContextBarProps) {
  const canNavigate = totalMatches > 1 && activeMatchIndex !== null;
  const atFirstMatch = activeMatchIndex === 0;
  const atLastMatch = activeMatchIndex === totalMatches - 1;

  return (
    <div
      aria-live="polite"
      className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-yellow-200 bg-yellow-50/70 px-3 py-2.5 text-sm"
      role="status"
    >
      <div className="min-w-0">
        <p className="text-foreground">
          <span aria-hidden="true" className="mr-1">
            🔎
          </span>
          Search result for: <span className="font-medium">{query}</span>
        </p>
        <p className="mt-0.5 text-muted-foreground">
          {totalMatches && activeMatchIndex !== null
            ? `${activeMatchIndex + 1} of ${totalMatches} match${
                totalMatches === 1 ? "" : "es"
              }`
            : "Search text was not found in this section."}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-1">
        {canNavigate ? (
          <>
            <button
              aria-label="Previous search match"
              className="inline-flex size-8 items-center justify-center rounded border bg-background text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              disabled={atFirstMatch}
              onClick={onPrevious}
              type="button"
            >
              <span aria-hidden="true">↑</span>
            </button>
            <button
              aria-label="Next search match"
              className="inline-flex size-8 items-center justify-center rounded border bg-background text-sm hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
              disabled={atLastMatch}
              onClick={onNext}
              type="button"
            >
              <span aria-hidden="true">↓</span>
            </button>
          </>
        ) : null}
        {clearSearchHref ? (
          <button
            aria-label="Clear search highlight"
            className="ml-1 rounded px-2 py-1 text-sm font-medium text-primary hover:bg-yellow-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={onClear}
            type="button"
          >
            Clear
          </button>
        ) : null}
      </div>
    </div>
  );
}
