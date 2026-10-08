"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from "react";
import { useRouter } from "next/navigation";

import {
  addAnnotationCommentAction,
  createAnnotationAction,
  deleteAnnotationAction,
  updateAnnotationAction,
} from "@/app/laws/actions";
import {
  findReaderSearchMatches,
  initialReaderSearchMatchIndex,
  nextReaderSearchMatchIndex,
  previousReaderSearchMatchIndex,
  type ReaderSearchContext,
} from "@/modules/legal/reader-search";

import { AnnotationPanel } from "./annotation-panel";
import { ReaderContent, type ReaderAnnotation } from "./reader-content";
import { ReaderSearchContextBar } from "./reader-search-context-bar";

type Selection = { text: string; start: number; end: number; rect: DOMRect };
type ReaderSearchState = {
  dismissed: boolean;
  key: string;
  selectedMatchIndex: number | null;
};

type InteractiveReaderProps = {
  annotations: ReaderAnnotation[];
  clearSearchHref?: string;
  content: unknown;
  revisionId: string;
  searchContext?: ReaderSearchContext;
  sectionId: string;
  sectionLabel: string;
};

export function InteractiveReader({
  annotations,
  clearSearchHref,
  content,
  revisionId,
  searchContext,
  sectionId,
  sectionLabel,
}: InteractiveReaderProps) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [activeAnnotation, setActiveAnnotation] = useState<{
    annotation: ReaderAnnotation;
    rect: DOMRect;
  } | null>(null);
  const [highlightMenu, setHighlightMenu] = useState<{
    annotation: ReaderAnnotation;
    rect: DOMRect;
  } | null>(null);
  const [commentingSelection, setCommentingSelection] = useState(false);
  const [selectionComment, setSelectionComment] = useState("");
  const [expanded, setExpanded] = useState(false);
  const [newComment, setNewComment] = useState(false);
  const [, startTransition] = useTransition();
  const router = useRouter();

  const searchContextKey = getSearchContextKey(searchContext, revisionId);
  const [readerSearchState, setReaderSearchState] = useState<ReaderSearchState>(
    () => ({
      dismissed: false,
      key: searchContextKey,
      selectedMatchIndex: null,
    }),
  );
  const currentReaderSearchState =
    readerSearchState.key === searchContextKey
      ? readerSearchState
      : {
          dismissed: false,
          key: searchContextKey,
          selectedMatchIndex: null,
        };
  const visibleSearchContext =
    searchContext && !currentReaderSearchState.dismissed
      ? searchContext
      : undefined;
  const searchMatches = useMemo(
    () =>
      visibleSearchContext
        ? findReaderSearchMatches(content, visibleSearchContext)
        : [],
    [content, visibleSearchContext],
  );
  const activeSearchMatchIndex = visibleSearchContext
    ? currentReaderSearchState.selectedMatchIndex !== null &&
      currentReaderSearchState.selectedMatchIndex < searchMatches.length
      ? currentReaderSearchState.selectedMatchIndex
      : initialReaderSearchMatchIndex(searchMatches.length)
    : null;
  const lastScrolledMatch = useRef<string | null>(null);

  useEffect(() => {
    if (!visibleSearchContext || activeSearchMatchIndex === null) return;

    const scrollKey = `${searchContextKey}:${activeSearchMatchIndex}`;
    if (lastScrolledMatch.current === scrollKey) return;

    const animationFrame = window.requestAnimationFrame(() => {
      const target = document.querySelector<HTMLElement>(
        `[data-search-match="${activeSearchMatchIndex}"]`,
      );
      if (!target) return;

      target.scrollIntoView({
        behavior: "smooth",
        block: "center",
        inline: "nearest",
      });
      lastScrolledMatch.current = scrollKey;
    });

    return () => window.cancelAnimationFrame(animationFrame);
  }, [
    activeSearchMatchIndex,
    searchContextKey,
    searchMatches.length,
    visibleSearchContext,
  ]);

  useEffect(() => {
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveAnnotation(null);
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, []);

  useEffect(() => {
    const closeOutside = (event: PointerEvent) => {
      if ((event.target as Element).closest("[data-reader-overlay]")) return;
      setSelection(null);
      setCommentingSelection(false);
      setActiveAnnotation(null);
      setHighlightMenu(null);
      setNewComment(false);
    };
    document.addEventListener("pointerdown", closeOutside);
    return () => document.removeEventListener("pointerdown", closeOutside);
  }, []);

  const create = (value: Selection, noteContent?: string) => {
    const form = new FormData();
    form.set("sectionId", sectionId);
    form.set("revisionId", revisionId);
    form.set("selectedText", value.text);
    form.set("start", String(value.start));
    form.set("end", String(value.end));
    if (noteContent) form.set("noteContent", noteContent);
    startTransition(async () => {
      await createAnnotationAction(form);
      setSelection(null);
      router.refresh();
    });
  };
  const addComment = (annotationId: string, commentContent: string) => {
    const form = new FormData();
    form.set("annotationId", annotationId);
    form.set("commentContent", commentContent);
    startTransition(async () => {
      await addAnnotationCommentAction(form);
      setNewComment(false);
      router.refresh();
    });
  };
  const updateComment = (commentId: string, commentContent: string) => {
    const form = new FormData();
    form.set("commentId", commentId);
    form.set("noteContent", commentContent);
    startTransition(async () => {
      await updateAnnotationAction(form);
      router.refresh();
    });
  };
  const deleteHighlight = (annotation: ReaderAnnotation) => {
    if (
      annotation.comments.length &&
      !window.confirm(
        `This highlight has ${annotation.comments.length} comment${
          annotation.comments.length === 1 ? "" : "s"
        }. Deleting it will also remove its attached comments. Continue?`,
      )
    ) {
      return;
    }
    const form = new FormData();
    form.set("annotationId", annotation.id);
    startTransition(async () => {
      await deleteAnnotationAction(form);
      setHighlightMenu(null);
      router.refresh();
    });
  };
  const openPanel = (annotationId: string) => {
    document
      .getElementById(`annotation-${annotationId}`)
      ?.scrollIntoView({ behavior: "smooth", block: "center" });
    setActiveAnnotation(null);
  };
  const popupStyle = activeAnnotation
    ? {
        left: Math.max(
          8,
          Math.min(activeAnnotation.rect.left, window.innerWidth - 340),
        ),
        top: Math.min(activeAnnotation.rect.bottom + 8, window.innerHeight - 280),
      }
    : undefined;
  const previousSearchMatch = previousReaderSearchMatchIndex(
    activeSearchMatchIndex,
    searchMatches.length,
  );
  const nextSearchMatch = nextReaderSearchMatchIndex(
    activeSearchMatchIndex,
    searchMatches.length,
  );

  return (
    <>
      <section className="relative rounded-xl border bg-card p-5 sm:p-7">
        <h2 className="mb-5 font-semibold">Section content</h2>
        {visibleSearchContext ? (
          <ReaderSearchContextBar
            activeMatchIndex={activeSearchMatchIndex}
            clearSearchHref={clearSearchHref}
            onClear={() => {
              if (!clearSearchHref) return;
              setReaderSearchState({
                dismissed: true,
                key: searchContextKey,
                selectedMatchIndex: null,
              });
              router.replace(clearSearchHref, { scroll: false });
            }}
            onNext={() =>
              setReaderSearchState({
                dismissed: false,
                key: searchContextKey,
                selectedMatchIndex: nextSearchMatch,
              })
            }
            onPrevious={() =>
              setReaderSearchState({
                dismissed: false,
                key: searchContextKey,
                selectedMatchIndex: previousSearchMatch,
              })
            }
            query={visibleSearchContext.query}
            totalMatches={searchMatches.length}
          />
        ) : null}
        <ReaderContent
          activeSearchMatchIndex={activeSearchMatchIndex}
          annotations={annotations}
          content={content}
          onAnnotationClick={(annotation, rect) => {
            setActiveAnnotation({ annotation, rect });
            setExpanded(false);
            setNewComment(false);
          }}
          onHighlightClick={(annotation, rect) => setHighlightMenu({ annotation, rect })}
          onSelection={(next) => {
            setSelection(next);
            setCommentingSelection(false);
          }}
          searchMatches={searchMatches}
        />
        {selection ? (
          <div
            className="fixed z-30 flex gap-2 rounded-lg border bg-white p-2 shadow-lg"
            data-reader-overlay
            style={{
              left: Math.max(8, selection.rect.left),
              top: Math.max(8, selection.rect.top - 48),
            }}
          >
            <button
              className="rounded bg-primary px-3 py-2 text-sm text-primary-foreground"
              onClick={() => create(selection)}
              type="button"
            >
              Highlight
            </button>
            {commentingSelection ? (
              <>
                <textarea
                  aria-label="Comment on selected text"
                  className="min-h-10 w-44 border p-1 text-sm"
                  onChange={(event) => setSelectionComment(event.target.value)}
                  value={selectionComment}
                />
                <button
                  className="rounded border px-3 py-2 text-sm"
                  disabled={!selectionComment.trim()}
                  onClick={() => create(selection, selectionComment.trim())}
                  type="button"
                >
                  Save comment
                </button>
              </>
            ) : (
              <button
                className="rounded border px-3 py-2 text-sm"
                onClick={() => setCommentingSelection(true)}
                type="button"
              >
                Add comment
              </button>
            )}
          </div>
        ) : null}
        {highlightMenu ? (
          <HighlightMenu
            annotation={highlightMenu.annotation}
            onAddComment={() => {
              setActiveAnnotation(highlightMenu);
              setHighlightMenu(null);
              setNewComment(true);
            }}
            onDelete={() => deleteHighlight(highlightMenu.annotation)}
            onViewComments={() => {
              setActiveAnnotation(highlightMenu);
              setHighlightMenu(null);
            }}
            style={{
              left: highlightMenu.rect.left,
              top: highlightMenu.rect.bottom + 8,
            }}
          />
        ) : null}
        {activeAnnotation ? (
          <CommentPopover
            annotation={activeAnnotation.annotation}
            expanded={expanded}
            newComment={newComment}
            onAddComment={addComment}
            onClose={() => setActiveAnnotation(null)}
            onExpand={() => setExpanded(true)}
            onOpenPanel={openPanel}
            onStartAdd={() => setNewComment(true)}
            onUpdateComment={updateComment}
            style={popupStyle}
          />
        ) : null}
      </section>
      <AnnotationPanel
        annotations={annotations}
        revisionId={revisionId}
        sectionId={sectionId}
        sectionLabel={sectionLabel}
        selection={null}
      />
    </>
  );
}

function getSearchContextKey(
  searchContext: ReaderSearchContext | undefined,
  revisionId: string,
) {
  if (!searchContext) return "";
  return [
    revisionId,
    searchContext.exactPhrase ? "exact" : "terms",
    searchContext.query,
    ...searchContext.terms,
  ].join("\u0000");
}

function CommentPopover({
  annotation,
  expanded,
  newComment,
  onAddComment,
  onClose,
  onExpand,
  onOpenPanel,
  onStartAdd,
  onUpdateComment,
  style,
}: {
  annotation: ReaderAnnotation;
  expanded: boolean;
  newComment: boolean;
  onAddComment: (id: string, content: string) => void;
  onClose: () => void;
  onExpand: () => void;
  onOpenPanel: (id: string) => void;
  onStartAdd: () => void;
  onUpdateComment: (id: string, content: string) => void;
  style?: { left: number; top: number };
}) {
  const [value, setValue] = useState("");
  const [position, setPosition] = useState(style ?? { left: 8, top: 8 });
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | null>(
    null,
  );
  const [editingCommentId, setEditingCommentId] = useState<string | null>(null);
  const [editingValue, setEditingValue] = useState("");
  const width = expanded ? 560 : 320;
  const move = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!dragOffset) return;
    setPosition({
      left: Math.max(
        8,
        Math.min(event.clientX - dragOffset.x, window.innerWidth - Math.min(width, window.innerWidth - 16)),
      ),
      top: Math.max(8, Math.min(event.clientY - dragOffset.y, window.innerHeight - 80)),
    });
  };
  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if ((event.target as HTMLElement).closest("button")) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragOffset({
      x: event.clientX - position.left,
      y: event.clientY - position.top,
    });
  };
  const stopDrag = () => setDragOffset(null);

  return (
    <div
      aria-label="Comments on this highlight"
      className={`fixed z-40 overflow-hidden rounded-lg border bg-white shadow-lg ${
        expanded ? "w-[min(560px,calc(100vw-2rem))]" : "w-80"
      }`}
      data-reader-overlay
      role="dialog"
      style={position}
    >
      <div
        className={`flex items-center justify-between border-b bg-slate-50 px-3 py-2 ${
          dragOffset ? "cursor-grabbing select-none" : "cursor-grab"
        }`}
        onPointerDown={startDrag}
        onPointerMove={move}
        onPointerUp={stopDrag}
      >
        <span aria-hidden="true" className="text-slate-500">
          ⠿
        </span>
        <p className="flex-1 px-2 text-sm font-semibold">
          Comments{annotation.comments.length > 1 ? ` (${annotation.comments.length})` : ""}
        </p>
        <button
          aria-label="Close comments"
          className="rounded px-2 text-muted-foreground hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          onClick={onClose}
          type="button"
        >
          ×
        </button>
      </div>
      <div className="space-y-3 p-4">
        <blockquote className="rounded border bg-muted p-2 text-sm">
          “{annotation.selectedText}”
        </blockquote>
        <ol className="space-y-2">
          {annotation.comments.map((comment, index) => (
            <li
              className="rounded border border-amber-100 bg-amber-50 px-3 py-2 text-sm leading-6"
              key={comment.id}
            >
              {editingCommentId === comment.id ? (
                <>
                  <textarea
                    aria-label="Edit comment"
                    className="min-h-20 w-full border p-2 text-sm"
                    onChange={(event) => setEditingValue(event.target.value)}
                    value={editingValue}
                  />
                  <div className="mt-2 flex gap-2">
                    <button
                      className="rounded bg-primary px-2 py-1 text-xs text-primary-foreground"
                      disabled={!editingValue.trim()}
                      onClick={() => {
                        onUpdateComment(comment.id, editingValue.trim());
                        setEditingCommentId(null);
                      }}
                      type="button"
                    >
                      Save
                    </button>
                    <button
                      className="rounded border px-2 py-1 text-xs"
                      onClick={() => setEditingCommentId(null)}
                      type="button"
                    >
                      Cancel
                    </button>
                  </div>
                </>
              ) : (
                <div className="flex items-start justify-between gap-2">
                  <span>
                    <span aria-hidden="true" className="mr-1 text-amber-700">
                      💬
                    </span>
                    {annotation.comments.length > 1 ? `${index + 1}. ` : ""}
                    {comment.commentContent}
                  </span>
                  <button
                    className="text-xs text-primary hover:underline"
                    onClick={() => {
                      setEditingCommentId(comment.id);
                      setEditingValue(comment.commentContent);
                    }}
                    type="button"
                  >
                    Edit
                  </button>
                </div>
              )}
            </li>
          ))}
        </ol>
        {newComment ? (
          <div>
            <textarea
              aria-label="New comment"
              className="min-h-20 w-full border p-2 text-sm"
              onChange={(event) => setValue(event.target.value)}
              value={value}
            />
            <button
              className="mt-2 rounded bg-primary px-3 py-2 text-sm text-primary-foreground"
              disabled={!value.trim()}
              onClick={() => onAddComment(annotation.id, value.trim())}
              type="button"
            >
              Save comment
            </button>
          </div>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <button
            className="rounded border bg-white px-3 py-2 text-sm font-medium text-primary hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            onClick={onStartAdd}
            type="button"
          >
            + Add comment
          </button>
          <button
            className="rounded border bg-white px-3 py-2 text-sm font-medium text-primary hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            onClick={() => onOpenPanel(annotation.id)}
            type="button"
          >
            ↗ Open in comments panel
          </button>
          {!expanded ? (
            <button
              className="rounded border bg-white px-3 py-2 text-sm font-medium text-primary hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              onClick={onExpand}
              type="button"
            >
              ⛶ Expand
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function HighlightMenu({
  annotation,
  onAddComment,
  onDelete,
  onViewComments,
  style,
}: {
  annotation: ReaderAnnotation;
  onAddComment: () => void;
  onDelete: () => void;
  onViewComments: () => void;
  style: { left: number; top: number };
}) {
  return (
    <div
      className="fixed z-40 flex flex-wrap gap-2 rounded-lg border bg-white p-2 shadow-lg"
      data-reader-overlay
      role="menu"
      style={{
        left: Math.max(8, Math.min(style.left, window.innerWidth - 280)),
        top: Math.min(style.top, window.innerHeight - 80),
      }}
    >
      <button
        className="rounded border px-3 py-2 text-sm text-primary hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        onClick={onAddComment}
        type="button"
      >
        + Add comment
      </button>
      {annotation.comments.length ? (
        <button
          className="rounded border px-3 py-2 text-sm text-primary hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          onClick={onViewComments}
          type="button"
        >
          View comments
        </button>
      ) : null}
      <button
        className="rounded border px-3 py-2 text-sm text-destructive hover:bg-red-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
        onClick={onDelete}
        type="button"
      >
        Delete highlight
      </button>
    </div>
  );
}
