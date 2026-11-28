"use client";

import { type CSSProperties, type ReactNode, useEffect } from "react";

import {
  citationTargetHref,
  citationTargetId,
  collectAmendmentCitations,
} from "@/modules/legal/citations";
import {
  normalizedParagraphIndent,
  PARAGRAPH_INDENT_WIDTH_EM,
} from "@/modules/legal/paragraph-indentation";
import type { SearchTextMatch } from "@/modules/legal/search-presentation";
import {
  getReaderCitationNumbers,
  getReaderDocumentText,
} from "@/modules/legal/reader-search";

export type ReaderAnnotation = {
  id: string;
  selectedText: string;
  anchor: { start: number; end: number };
  comments: { id: string; commentContent: string }[];
};

type RichNode = {
  attrs?: Record<string, unknown>;
  content?: RichNode[];
  marks?: { type?: string }[];
  text?: string;
  type?: string;
};

type ReaderContentProps = {
  activeSearchMatchIndex?: number | null;
  annotations: ReaderAnnotation[];
  content: unknown;
  onAnnotationClick?: (annotation: ReaderAnnotation, rect: DOMRect) => void;
  onHighlightClick?: (annotation: ReaderAnnotation, rect: DOMRect) => void;
  onSelection?: (selection: {
    text: string;
    start: number;
    end: number;
    rect: DOMRect;
  }) => void;
  searchMatches?: readonly SearchTextMatch[];
  sectionId?: string;
};

/**
 * Safe rich-text reader that preserves private annotation anchors while
 * projecting transient search ranges into the same text-node boundaries.
 */
export function ReaderContent({
  activeSearchMatchIndex = null,
  annotations,
  content,
  onAnnotationClick,
  onHighlightClick,
  onSelection,
  searchMatches = [],
  sectionId = "section",
}: ReaderContentProps) {
  const citationEntries = collectAmendmentCitations(content);
  const citationNumbers = getReaderCitationNumbers(content);
  const documentTextLength = getReaderDocumentText(content).length;

  const length = (node: RichNode): number =>
    node.type === "text"
      ? (node.text || "").length
      : node.type === "amendmentCitation"
        ? String(citationNumbers.get(node) || "").length
      : (node.content || []).reduce((total, child) => total + length(child), 0) +
        (isTableCell(node) ? 1 : 0);

  const renderText = (text: string, key: string, offset: number) => {
    const annotationBoundaries = annotations.flatMap((annotation) => [
      Math.max(0, annotation.anchor.start - offset),
      Math.min(text.length, annotation.anchor.end - offset),
    ]);
    const searchBoundaries = searchMatches.flatMap((match) => [
      Math.max(0, match.start - offset),
      Math.min(text.length, match.end - offset),
    ]);
    const boundaries = [
      ...new Set(
        [0, text.length, ...annotationBoundaries, ...searchBoundaries].filter(
          (point) => point >= 0 && point <= text.length,
        ),
      ),
    ].sort((left, right) => left - right);

    return boundaries.slice(0, -1).map((start, index) => {
      const finish = boundaries[index + 1];
      if (finish <= start) return null;

      const absoluteStart = offset + start;
      const absoluteFinish = offset + finish;
      const annotation = annotations.find(
        (candidate) =>
          candidate.anchor.start <= absoluteStart &&
          candidate.anchor.end >= absoluteFinish,
      );
      const searchMatchIndex = searchMatches.findIndex(
        (candidate) =>
          candidate.start <= absoluteStart && candidate.end >= absoluteFinish,
      );
      const segment = text.slice(start, finish);
      const searchSegment =
        searchMatchIndex < 0 ? (
          segment
        ) : (
          <mark
            className={
              activeSearchMatchIndex === searchMatchIndex
                ? "scroll-mt-28 rounded bg-yellow-300/80 px-0.5 ring-1 ring-amber-500/60"
                : "scroll-mt-28 rounded bg-yellow-200/70 px-0.5"
            }
            data-search-highlight="true"
            data-search-match={searchMatchIndex}
            key={`search-${key}-${start}`}
          >
            {segment}
          </mark>
        );

      if (!annotation) return searchSegment;

      const commentCount = annotation.comments.length;
      return (
        <mark
          className="rounded bg-yellow-100 px-0.5 text-inherit"
          key={`${key}-${start}`}
        >
          <span
            className="cursor-pointer select-text"
            onClick={(event) => {
              if (window.getSelection()?.isCollapsed) {
                onHighlightClick?.(annotation, event.currentTarget.getBoundingClientRect());
              }
            }}
          >
            {searchSegment}
          </span>
          {commentCount && absoluteStart === annotation.anchor.start ? (
            <button
              aria-label={
                commentCount === 1
                  ? "View comment"
                  : `View ${commentCount} comments`
              }
              className="ml-1 inline-flex h-6 min-w-6 items-center justify-center gap-0.5 align-middle text-primary hover:rounded hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              data-annotation-control="true"
              onClick={(event) => {
                event.stopPropagation();
                onAnnotationClick?.(annotation, event.currentTarget.getBoundingClientRect());
              }}
              type="button"
            >
              <span aria-hidden="true" className="text-[18px] leading-none">
                💬
              </span>
              {commentCount > 1 ? (
                <span className="text-xs font-medium leading-none">
                  {commentCount}
                </span>
              ) : null}
            </button>
          ) : null}
        </mark>
      );
    });
  };

  const render = (node: RichNode, key: string, offset = 0): ReactNode => {
    if (node.type === "text") {
      return renderMarkedText(
        renderText(node.text || "", key, offset),
        node.marks,
        key,
      );
    }

    if (node.type === "amendmentCitation") {
      const citationId =
        typeof node.attrs?.citationId === "string" ? node.attrs.citationId : "";
      const number = citationNumbers.get(node);
      if (!citationId || !number) return null;
      return (
        <a
          aria-label={`Go to amendment citation ${number}`}
          className="ml-0.5 text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          data-structured-citation="true"
          href={citationTargetHref(sectionId, citationId)}
          key={key}
        >
          <sup className="align-super text-[0.72em] leading-none">
            {renderText(String(number), key, offset)}
          </sup>
        </a>
      );
    }

    const children = (node.content || []).map((child, index, nodes) =>
      render(
        child,
        `${key}-${index}`,
        offset +
          nodes
            .slice(0, index)
            .reduce((total, earlier) => total + length(earlier), 0),
      ),
    );

    if (node.type === "paragraph") {
      return (
        <p className="mb-4 leading-8" key={key} style={paragraphStyle(node.attrs)}>
          {children}
        </p>
      );
    }
    if (node.type === "bulletList") {
      return (
        <ul className="mb-4 list-disc space-y-2 pl-6" key={key}>
          {children}
        </ul>
      );
    }
    if (node.type === "orderedList") {
      return (
        <ol className="mb-4 list-decimal space-y-2 pl-6" key={key}>
          {children}
        </ol>
      );
    }
    if (node.type === "listItem") return <li key={key}>{children}</li>;
    if (node.type === "table") {
      return (
        <div className="mb-4 overflow-x-auto" key={key}>
          <table className="min-w-full border-collapse border border-border text-left text-sm">
            <tbody>{children}</tbody>
          </table>
        </div>
      );
    }
    if (node.type === "tableRow") return <tr key={key}>{children}</tr>;
    if (node.type === "tableHeader") {
      return (
        <th
          className="border border-border bg-muted px-3 py-2 align-top font-semibold"
          colSpan={tableSpan(node.attrs?.colspan)}
          key={key}
          rowSpan={tableSpan(node.attrs?.rowspan)}
          scope="col"
        >
          {children}<TableCellSeparator />
        </th>
      );
    }
    if (node.type === "tableCell") {
      return (
        <td
          className="border border-border px-3 py-2 align-top"
          colSpan={tableSpan(node.attrs?.colspan)}
          key={key}
          rowSpan={tableSpan(node.attrs?.rowspan)}
        >
          {children}<TableCellSeparator />
        </td>
      );
    }
    if (node.type === "heading") {
      return (
        <h3 className="mb-3 mt-7 text-xl font-semibold" key={key}>
          {children}
        </h3>
      );
    }
    if (node.type === "hardBreak") return <br key={key} />;
    return <>{children}</>;
  };

  const select = () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed || !selection.rangeCount) return;

    const text = selection.toString();
    const root = document.getElementById("legal-reader-content");
    if (!root || !text.trim() || !root.contains(selection.anchorNode)) return;

    const range = selection.getRangeAt(0);
    const start = legalTextOffset(root, range.startContainer, range.startOffset);
    const end = legalTextOffset(root, range.endContainer, range.endOffset);
    if (start === null || end === null || end <= start) return;

    onSelection?.({ text, start, end, rect: range.getBoundingClientRect() });
  };

  useEffect(() => {
    const captureSelection = () => window.requestAnimationFrame(select);
    document.addEventListener("selectionchange", captureSelection);
    return () => document.removeEventListener("selectionchange", captureSelection);
  });

  const captureAfterSelection = () => window.setTimeout(select, 0);

  return (
    <div>
      <article
        className="max-w-[78ch] text-[1.05rem]"
        id="legal-reader-content"
        onDoubleClick={captureAfterSelection}
        onKeyUp={captureAfterSelection}
        onMouseUp={captureAfterSelection}
        onPointerUp={captureAfterSelection}
      >
        {render(content as RichNode, "root")}
        {citationEntries.length ? (
          <section className="mt-8 border-t pt-5" aria-labelledby="amendment-citations-heading">
            <h3
              className="text-lg font-semibold"
              data-reader-noncontent="true"
              id="amendment-citations-heading"
            >
              Citations
            </h3>
            <ol className="mt-3 list-decimal space-y-2 pl-6">
              {citationEntries.map((citation, index) => {
                const footnoteOffset =
                  documentTextLength +
                  citationEntries
                    .slice(0, index)
                    .reduce((total, earlier) => total + earlier.description.length, 0);
                return (
                  <li
                    className="scroll-mt-28 leading-7"
                    id={citationTargetId(sectionId, citation.citationId)}
                    key={citation.citationId || `citation-${index}`}
                  >
                    {renderText(
                      citation.description,
                      `citation-footnote-${citation.citationId || index}`,
                      footnoteOffset,
                    )}
                  </li>
                );
              })}
            </ol>
          </section>
        ) : null}
      </article>
    </div>
  );
}

function tableSpan(value: unknown) {
  return typeof value === "number" && Number.isInteger(value) && value > 1
    ? value
    : undefined;
}

function isTableCell(node: RichNode) {
  return node.type === "tableCell" || node.type === "tableHeader";
}

function paragraphStyle(attrs: RichNode["attrs"]): CSSProperties | undefined {
  const indent = normalizedParagraphIndent(attrs?.indent);
  const textAlign = attrs?.textAlign;
  const style: CSSProperties = {};

  if (Number.isInteger(indent) && indent > 0) {
    style.marginLeft = `${indent * PARAGRAPH_INDENT_WIDTH_EM}em`;
  }
  if (textAlign === "center" || textAlign === "right") {
    style.textAlign = textAlign;
  }

  return Object.keys(style).length ? style : undefined;
}

function TableCellSeparator() {
  return <span aria-hidden="true" className="sr-only"> </span>;
}

function legalTextOffset(root: HTMLElement, container: Node, offset: number) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let total = 0;
  let node = walker.nextNode();

  while (node) {
    const parent = node.parentElement;
    if (!parent?.closest("[data-annotation-control], [data-reader-noncontent]")) {
      if (node === container) {
        return total + Math.min(offset, node.textContent?.length || 0);
      }
      total += node.textContent?.length || 0;
    }
    node = walker.nextNode();
  }

  return null;
}

function renderMarkedText(
  children: ReactNode,
  marks: RichNode["marks"],
  key: string,
): ReactNode {
  return (marks || []).reduce<ReactNode>((current, mark, index) => {
    const markKey = `${key}-mark-${index}`;
    if (mark.type === "bold") return <strong key={markKey}>{current}</strong>;
    if (mark.type === "italic") return <em key={markKey}>{current}</em>;
    if (mark.type === "underline") return <u key={markKey}>{current}</u>;
    if (mark.type === "superscript") return <sup key={markKey}>{current}</sup>;
    return current;
  }, children);
}
