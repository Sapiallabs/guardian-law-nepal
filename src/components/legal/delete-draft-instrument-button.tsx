"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useState } from "react";
import { useFormStatus } from "react-dom";

type DeleteInstrumentAction = (formData: FormData) => void | Promise<void>;

function DeleteInstrumentSubmitButton({
  published,
  confirmationReady,
}: {
  published: boolean;
  confirmationReady: boolean;
}) {
  const { pending } = useFormStatus();

  return (
    <button
      className="rounded border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm font-medium text-destructive hover:bg-destructive/20 disabled:cursor-not-allowed disabled:opacity-60"
      disabled={pending || !confirmationReady}
      type="submit"
    >
      {pending
        ? "Deleting…"
        : published
          ? "Permanently delete instrument"
          : "Delete draft"}
    </button>
  );
}

export function DeleteInstrumentButton({
  action,
  lawId,
  published,
  title,
}: {
  action: DeleteInstrumentAction;
  lawId: string;
  published: boolean;
  title: string;
}) {
  const [confirmation, setConfirmation] = useState("");
  const confirmationReady = !published || confirmation === "DELETE";

  return (
    <AlertDialog.Root onOpenChange={(open) => !open && setConfirmation("")}>
      <AlertDialog.Trigger
        className="rounded px-2 py-1 text-sm font-medium text-destructive hover:bg-destructive/10"
        type="button"
      >
        {published ? "Delete" : "Delete draft"}
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-40 bg-black/40" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-5 shadow-xl">
          <div className="space-y-2">
            <AlertDialog.Title className="text-lg font-semibold">
              {published
                ? "Delete published legal instrument?"
                : "Delete draft?"}
            </AlertDialog.Title>
            <AlertDialog.Description className="text-sm text-muted-foreground">
              {published ? (
                <>
                  This instrument has been published and may contain legal
                  history, amendments, links, bookmarks, annotations, and other
                  dependent records. Deleting it may permanently remove
                  associated data. This action cannot be undone.
                </>
              ) : (
                <>
                  This will permanently delete{" "}
                  <span className="font-medium text-foreground">{title}</span>
                  {" "}and its unpublished draft content. This action cannot
                  be undone.
                </>
              )}
            </AlertDialog.Description>
          </div>
          <form action={action} className="mt-5 space-y-4">
            <input name="lawId" type="hidden" value={lawId} />
            {published ? (
              <label className="grid gap-1 text-sm font-medium">
                Type <span className="font-mono">DELETE</span> to confirm
                permanent removal
                <input
                  aria-label="Type DELETE to confirm permanent removal"
                  className="rounded border bg-background px-3 py-2 font-mono text-sm"
                  name="publishedDeletionConfirmation"
                  onChange={(event) => setConfirmation(event.target.value)}
                  value={confirmation}
                />
              </label>
            ) : null}
            <div className="flex justify-end gap-3">
              <AlertDialog.Close
                className="rounded border px-3 py-2 text-sm font-medium hover:bg-muted"
                type="button"
              >
                Cancel
              </AlertDialog.Close>
              <DeleteInstrumentSubmitButton
                confirmationReady={confirmationReady}
                published={published}
              />
            </div>
          </form>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
