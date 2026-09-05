"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";

import {
  createAnnotationAction,
  deleteAnnotationAction,
  deleteAnnotationCommentAction,
  updateAnnotationAction,
} from "@/app/laws/actions";
import { annotationDisplayNumber } from "@/modules/legal/user-comments";

type Annotation = {
  id: string;
  selectedText: string;
  comments: { id: string; commentContent: string }[];
};
type Selection = { text: string; start: number; end: number } | null;

function commentEntries(annotations: Annotation[]) {
  return annotations.flatMap<{ annotation: Annotation; comment: Annotation["comments"][number] | null }>((annotation) => annotation.comments.length ? annotation.comments.map((comment) => ({ annotation, comment })) : [{ annotation, comment: null }]);
}

export function AnnotationPanel({
  sectionId,
  sectionLabel,
  revisionId,
  annotations,
  selection,
}: {
  sectionId: string;
  sectionLabel: string;
  revisionId: string;
  annotations: Annotation[];
  selection: Selection;
}) {
  const [editingAnnotationId, setEditingAnnotationId] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  const router = useRouter();

  const submitUpdate = (commentId: string, noteContent: string) => {
    const form = new FormData();
    form.set("commentId", commentId);
    form.set("noteContent", noteContent);
    startTransition(async () => {
      await updateAnnotationAction(form);
      setEditingAnnotationId(null);
      router.refresh();
    });
  };
  const remove = (annotationId: string, commentId?: string) => {
    const form = new FormData();
    startTransition(async () => {
      if (commentId) { form.set("commentId", commentId); await deleteAnnotationCommentAction(form); }
      else { form.set("annotationId", annotationId); await deleteAnnotationAction(form); }
      router.refresh();
    });
  };

  return (
    <aside className="mt-8 rounded-xl border bg-card p-5">
      <h2 className="font-semibold">User comments</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Highlight text in this section to add a private comment. Only you can see these comments and notes.
      </p>

      {!selection && !annotations.length ? (
        <div className="mt-4 text-sm text-muted-foreground">
          <p>No user comments in this section.</p>
          <p className="mt-1">Highlight text to add your first private comment.</p>
        </div>
      ) : null}

      {selection ? (
        <form action={createAnnotationAction} className="mt-4 grid gap-2 border-t pt-4">
          <input name="sectionId" type="hidden" value={sectionId} />
          <input name="revisionId" type="hidden" value={revisionId} />
          <input name="selectedText" type="hidden" value={selection.text} />
          <input name="start" type="hidden" value={selection.start} />
          <input name="end" type="hidden" value={selection.end} />
          <Quote text={selection.text} />
          <textarea className="min-h-24 border p-2" name="noteContent" placeholder="Optional private comment" />
          <button className="w-fit rounded bg-primary px-3 py-2 text-sm text-primary-foreground">Save comment</button>
        </form>
      ) : null}

      {annotations.length ? (
        <>
          <div className="mt-5 hidden grid-cols-[45px_75px_minmax(0,1fr)_130px] gap-x-0 border-b pb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground md:grid">
            <span>S. no.</span>
            <span>Section</span>
            <span>Highlighted text</span>
            <span className="pl-3">Action</span>
          </div>
          <div>
            {commentEntries(annotations).map(({ annotation, comment }, index) => {
              const editing = editingAnnotationId === (comment?.id || annotation.id);
              const hasComment = Boolean(comment);

              return (
                <article
                  className="grid gap-x-0 gap-y-3 border-b py-4 last:border-b-0 md:grid-cols-[45px_75px_minmax(0,1fr)_130px]"
                  id={`annotation-${annotation.id}`}
                  key={comment?.id || annotation.id}
                >
                  <div className="text-sm font-medium">
                    <span className="md:hidden">{annotationDisplayNumber(index)} · </span>
                    <span className="hidden md:inline">{annotationDisplayNumber(index)}</span>
                    <span className="md:hidden">Section {sectionLabel}</span>
                  </div>
                  <div className="hidden text-sm text-muted-foreground md:block">Section {sectionLabel}</div>
                  <Quote text={annotation.selectedText} />
                  {!editing ? (
                    <button
                      className="w-fit text-left text-sm font-medium text-primary md:ml-3"
                      onClick={() => setEditingAnnotationId(comment?.id || annotation.id)}
                      type="button"
                    >
                      {hasComment ? "Edit" : "Add comment"}
                    </button>
                  ) : <div className="hidden md:block" />}

                  {editing ? (
                    <InlineCommentEditor
                      annotationId={annotation.id}
                      initialValue={comment?.commentContent || ""}
                      onCancel={() => setEditingAnnotationId(null)}
                      onSave={(value) => comment ? submitUpdate(comment.id, value) : undefined}
                    />
                  ) : (
                    <div className="rounded-md border border-amber-100 bg-amber-50 px-3 py-2 text-sm leading-6 md:col-span-3">
                      <span aria-hidden="true" className="text-amber-700">💬 </span><span className="font-bold">Comment:</span>{" "}
                      {hasComment ? comment?.commentContent : <span className="text-muted-foreground">Highlight only</span>}
                    </div>
                  )}

                  {!editing ? (
                    <button className="w-fit text-left text-sm text-destructive md:ml-3" onClick={() => remove(annotation.id, comment?.id)} type="button">Delete</button>
                  ) : null}
                </article>
              );
            })}
          </div>
        </>
      ) : null}
    </aside>
  );
}

function Quote({ text }: { text: string }) {
  return (
    <blockquote className="min-w-0 rounded bg-muted px-3 py-2 text-sm leading-5 text-foreground md:max-h-12 md:overflow-hidden">
      “{text}”
    </blockquote>
  );
}

function InlineCommentEditor({
  annotationId,
  initialValue,
  onCancel,
  onSave,
}: {
  annotationId: string;
  initialValue: string;
  onCancel: () => void;
  onSave: (value: string) => void;
}) {
  const [value, setValue] = useState(initialValue);

  return (
    <>
      <div className="grid gap-2 md:col-span-3">
        <label className="text-sm font-medium" htmlFor={`comment-${annotationId}`}>💬 Comment:</label>
        <textarea aria-label="Edit comment" className="min-h-24 w-full border p-2 text-sm" id={`comment-${annotationId}`} onChange={(event) => setValue(event.target.value)} value={value} />
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="rounded bg-primary px-3 py-2 text-sm text-primary-foreground" onClick={() => onSave(value)} type="button">Save changes</button>
        <button className="rounded border px-3 py-2 text-sm" onClick={onCancel} type="button">Cancel</button>
      </div>
    </>
  );
}
