"use client";

import { type ReactNode, useEffect } from "react";

export type ReaderAnnotation = {
  id: string;
  selectedText: string;
  anchor: { start: number; end: number };
  comments: { id: string; commentContent: string }[];
};
type RichNode = { type?: string; text?: string; content?: RichNode[] };

export function ReaderContent({ content, annotations, onSelection, onAnnotationClick, onHighlightClick }: { content: unknown; annotations: ReaderAnnotation[]; onSelection?: (selection: { text: string; start: number; end: number; rect: DOMRect }) => void; onAnnotationClick?: (annotation: ReaderAnnotation, rect: DOMRect) => void; onHighlightClick?: (annotation: ReaderAnnotation, rect: DOMRect) => void }) {
  const length = (node: RichNode): number => node.type === "text" ? (node.text || "").length : (node.content || []).reduce((total, child) => total + length(child), 0);
  const renderText = (text: string, key: string, offset: number) => {
    const boundaries = [...new Set([0, text.length, ...annotations.flatMap((annotation) => [Math.max(0, annotation.anchor.start - offset), Math.min(text.length, annotation.anchor.end - offset)]).filter((point) => point > 0 && point < text.length)])].sort((a, b) => a - b);
    return boundaries.slice(0, -1).map((start, index) => {
      const finish = boundaries[index + 1]; const absoluteStart = offset + start;
      const match = annotations.find((annotation) => annotation.anchor.start <= absoluteStart && annotation.anchor.end >= offset + finish);
      const segment = text.slice(start, finish);
      if (!match) return segment;
      const commentCount = match.comments.length;
      return <mark className="rounded bg-yellow-100 px-0.5 text-inherit" key={`${key}-${start}`}><span className="cursor-pointer select-text" onClick={(event) => { if (window.getSelection()?.isCollapsed) onHighlightClick?.(match, event.currentTarget.getBoundingClientRect()); }}>{segment}</span>{commentCount ? <button aria-label={commentCount === 1 ? "View comment" : `View ${commentCount} comments`} className="ml-1 inline-flex h-6 min-w-6 items-center justify-center gap-0.5 align-middle text-primary hover:rounded hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary" data-annotation-control="true" onClick={(event) => { event.stopPropagation(); onAnnotationClick?.(match, event.currentTarget.getBoundingClientRect()); }} type="button"><span aria-hidden="true" className="text-[18px] leading-none">💬</span>{commentCount > 1 ? <span className="text-xs font-medium leading-none">{commentCount}</span> : null}</button> : null}</mark>;
    });
  };
  const render = (node: RichNode, key: string, offset = 0): ReactNode => {
    if (node.type === "text") return renderText(node.text || "", key, offset);
    const children = (node.content || []).map((child, index, nodes) => render(child, `${key}-${index}`, offset + nodes.slice(0, index).reduce((total, earlier) => total + length(earlier), 0)));
    if (node.type === "paragraph") return <p key={key} className="mb-4 leading-8">{children}</p>;
    if (node.type === "bulletList") return <ul key={key} className="mb-4 list-disc space-y-2 pl-6">{children}</ul>;
    if (node.type === "orderedList") return <ol key={key} className="mb-4 list-decimal space-y-2 pl-6">{children}</ol>;
    if (node.type === "listItem") return <li key={key}>{children}</li>;
    if (node.type === "heading") return <h3 key={key} className="mb-3 mt-7 text-xl font-semibold">{children}</h3>;
    if (node.type === "hardBreak") return <br key={key} />;
    return <>{children}</>;
  };
  const select = () => { const selection = window.getSelection(); if (!selection || selection.isCollapsed || !selection.rangeCount) return; const text = selection.toString(); const root = document.getElementById("legal-reader-content"); if (!root || !text.trim() || !root.contains(selection.anchorNode)) return; const range = selection.getRangeAt(0); const start = legalTextOffset(root, range.startContainer, range.startOffset); const end = legalTextOffset(root, range.endContainer, range.endOffset); if (start === null || end === null || end <= start) return; onSelection?.({ text, start, end, rect: range.getBoundingClientRect() }); };
  useEffect(() => { const captureSelection = () => window.requestAnimationFrame(select); document.addEventListener("selectionchange", captureSelection); return () => document.removeEventListener("selectionchange", captureSelection); });
  const captureAfterSelection = () => window.setTimeout(select, 0);
  return <div><article id="legal-reader-content" className="text-[1.05rem]" onDoubleClick={captureAfterSelection} onKeyUp={captureAfterSelection} onMouseUp={captureAfterSelection} onPointerUp={captureAfterSelection}>{render(content as RichNode, "root")}</article></div>;
}

function legalTextOffset(root: HTMLElement, container: Node, offset: number) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let total = 0;
  let node = walker.nextNode();
  while (node) {
    const parent = node.parentElement;
    if (!parent?.closest("[data-annotation-control]")) {
      if (node === container) return total + Math.min(offset, node.textContent?.length || 0);
      total += node.textContent?.length || 0;
    }
    node = walker.nextNode();
  }
  return null;
}
