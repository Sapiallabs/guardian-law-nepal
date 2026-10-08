"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useState } from "react";
import { useFormStatus } from "react-dom";

import { deleteDraftActionClassName } from "./draft-action-styles";

type DeleteContentAction = (formData: FormData) => void | Promise<void>;

function DeleteSubmitButton({ label }: { label: string }) {
  const { pending } = useFormStatus();

  return (
    <button
      className="rounded border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive hover:bg-destructive/20 disabled:cursor-not-allowed disabled:opacity-60"
      disabled={pending}
      type="submit"
    >
      {pending ? "Deleting…" : label}
    </button>
  );
}

function DeleteSectionSubmitButton({
  disabled,
}: {
  disabled: boolean;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      className="rounded border border-destructive bg-destructive px-3 py-2 text-sm font-medium text-white enabled:hover:bg-destructive/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:border-border disabled:bg-muted disabled:text-muted-foreground"
      disabled={disabled || pending}
      type="submit"
    >
      {pending ? "Deleting…" : "Delete Section"}
    </button>
  );
}

function DeleteContentDialog({
  action,
  description,
  fields,
  submitLabel,
  title,
  triggerClassName = "rounded px-2 py-1 text-sm font-medium text-destructive hover:bg-destructive/10",
  triggerLabel = "Delete",
}: {
  action: DeleteContentAction;
  description: string;
  fields: Record<string, string>;
  submitLabel?: string;
  title: string;
  triggerClassName?: string;
  triggerLabel?: string;
}) {
  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger
        className={triggerClassName}
        type="button"
      >
        {triggerLabel}
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-40 bg-black/40" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-5 shadow-xl">
          <div className="space-y-2">
            <AlertDialog.Title className="text-lg font-semibold">
              {title}
            </AlertDialog.Title>
            <AlertDialog.Description className="text-sm text-muted-foreground">
              {description}
            </AlertDialog.Description>
          </div>
          <form action={action} className="mt-5 flex justify-end gap-3">
            {Object.entries(fields).map(([name, value]) => (
              <input key={name} name={name} type="hidden" value={value} />
            ))}
            <AlertDialog.Close
              className="rounded border px-3 py-2 text-sm font-medium hover:bg-muted"
              type="button"
            >
              Cancel
            </AlertDialog.Close>
            <DeleteSubmitButton label={submitLabel ?? title.replace("?", "")} />
          </form>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function DeleteSectionButton({
  action,
  hasPublishedHistory,
  impact,
  lawId,
  sectionId,
  sectionNumber,
  sectionTitle,
}: {
  action: DeleteContentAction;
  hasPublishedHistory: boolean;
  impact?: {
    annotationCount: number;
    bookmarkCount: number;
    draftRevisionCount: number;
    publishedRevisionCount: number;
    relatedLinkCount: number;
  } | null;
  lawId: string;
  sectionId: string;
  sectionNumber: string;
  sectionTitle: string;
}) {
  if (hasPublishedHistory) {
    return (
      <PublishedSectionDeleteDialog
        action={action}
        impact={impact}
        lawId={lawId}
        sectionId={sectionId}
        sectionNumber={sectionNumber}
        sectionTitle={sectionTitle}
      />
    );
  }

  return (
    <DeleteContentDialog
      action={action}
      description="This section has never been published. Its draft content and unpublished related data will be permanently deleted."
      fields={{ lawId, sectionId }}
      submitLabel="Delete Section"
      title="Delete draft section?"
    />
  );
}

function PublishedSectionDeleteDialog({
  action,
  impact,
  lawId,
  sectionId,
  sectionNumber,
  sectionTitle,
}: {
  action: DeleteContentAction;
  impact?: {
    annotationCount: number;
    bookmarkCount: number;
    draftRevisionCount: number;
    publishedRevisionCount: number;
    relatedLinkCount: number;
  } | null;
  lawId: string;
  sectionId: string;
  sectionNumber: string;
  sectionTitle: string;
}) {
  const [reason, setReason] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const ready = reason.trim().length > 0 && confirmation === "DELETE";

  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger
        className="rounded px-2 py-1 text-sm font-medium text-destructive hover:bg-destructive/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-destructive"
        type="button"
      >
        Delete
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-40 bg-black/40" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-5 shadow-xl">
          <AlertDialog.Title className="text-lg font-semibold">
            Delete published section?
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm text-muted-foreground">
            Section {sectionNumber} — {sectionTitle} has published revision history. Deleting it permanently removes this section and its related Guardian Learning Hub records. This action cannot be undone.
          </AlertDialog.Description>
          {impact ? (
            <div className="mt-4 rounded-md border bg-muted/40 p-3 text-sm">
              <p className="font-medium">Impact</p>
              <ul className="mt-2 space-y-1 text-muted-foreground">
                <li>{impact.publishedRevisionCount} published revision{impact.publishedRevisionCount === 1 ? "" : "s"}</li>
                <li>{impact.draftRevisionCount} working draft{impact.draftRevisionCount === 1 ? "" : "s"}</li>
                <li>{impact.relatedLinkCount} related link{impact.relatedLinkCount === 1 ? "" : "s"}</li>
                <li>{impact.bookmarkCount} bookmark{impact.bookmarkCount === 1 ? "" : "s"}</li>
                <li>{impact.annotationCount} user annotation{impact.annotationCount === 1 ? "" : "s"}</li>
              </ul>
            </div>
          ) : null}
          <form action={action} className="mt-5 grid gap-4">
            <input name="lawId" type="hidden" value={lawId} />
            <input name="sectionId" type="hidden" value={sectionId} />
            <label className="grid gap-1 text-sm font-medium">
              Reason for deletion *
              <textarea
                className="min-h-24 rounded border p-2"
                maxLength={500}
                name="deletionReason"
                onChange={(event) => setReason(event.target.value)}
                required
                value={reason}
              />
            </label>
            <label className="grid gap-1 text-sm font-medium">
              Type DELETE to confirm *
              <input
                className="rounded border p-2"
                name="publishedDeletionConfirmation"
                onChange={(event) => setConfirmation(event.target.value)}
                required
                value={confirmation}
              />
            </label>
            <div className="flex flex-wrap justify-end gap-3">
              <AlertDialog.Close
                className="rounded border px-3 py-2 text-sm font-medium hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                type="button"
              >
                Cancel
              </AlertDialog.Close>
              <DeleteSectionSubmitButton disabled={!ready} />
            </div>
          </form>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}

export function DeleteChapterButton({
  action,
  chapterId,
  chapterNumber,
  lawId,
}: {
  action: DeleteContentAction;
  chapterId: string;
  chapterNumber: string;
  lawId: string;
}) {
  return (
    <DeleteContentDialog
      action={action}
      description={`This permanently deletes the empty Chapter ${chapterNumber}. This action cannot be undone. Chapters containing sections or dependent legal records are protected.`}
      fields={{ chapterId, lawId }}
      title={`Delete Chapter ${chapterNumber}?`}
    />
  );
}

export function DeleteDraftButton({
  action,
  lawId,
  sectionId,
}: {
  action: DeleteContentAction;
  lawId: string;
  sectionId: string;
}) {
  return (
    <DeleteContentDialog
      action={action}
      description="This will remove the current unpublished draft only. The currently published revision will remain unchanged."
      fields={{ lawId, sectionId }}
      submitLabel="Delete Draft"
      title="Delete this draft?"
      triggerClassName={deleteDraftActionClassName}
      triggerLabel="Delete Draft"
    />
  );
}
