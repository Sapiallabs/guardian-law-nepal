import { splitSearchHighlightText } from "@/modules/legal/search-presentation";

type SearchResultSnippetProps = {
  className?: string;
  terms: readonly string[];
  text: string;
};

/** Renders plain-text search highlights without inserting raw HTML. */
export function SearchResultSnippet({
  className,
  terms,
  text,
}: SearchResultSnippetProps) {
  return (
    <span className={className}>
      {splitSearchHighlightText(text, terms).map((fragment, index) =>
        fragment.highlighted ? (
          <mark
            className="rounded bg-yellow-200/70 px-0.5 text-inherit"
            key={`${index}-${fragment.text}`}
          >
            {fragment.text}
          </mark>
        ) : (
          fragment.text
        ),
      )}
    </span>
  );
}
