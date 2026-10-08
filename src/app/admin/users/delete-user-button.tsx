"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { deleteUserAction } from "./actions";

export function DeleteUserButton({
  userId,
  userEmail,
  disabled,
}: {
  userId: string;
  userEmail: string;
  disabled: boolean;
}) {
  if (disabled) {
    return (
      <span className="inline-flex items-center gap-2">
        <button
          className="h-9 rounded-md border border-destructive/30 px-3 text-sm font-medium text-destructive opacity-60"
          disabled
          title="You cannot delete your own account."
          type="button"
        >
          Delete
        </button>
        <span className="text-xs text-muted-foreground">
          You cannot delete your own account.
        </span>
      </span>
    );
  }

  return (
    <AlertDialog.Root>
      <AlertDialog.Trigger
        className="h-9 rounded-md border border-destructive/30 px-3 text-sm font-medium text-destructive hover:bg-destructive/10"
        type="button"
      >
        Delete
      </AlertDialog.Trigger>
      <AlertDialog.Portal>
        <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-black/40" />
        <AlertDialog.Popup className="fixed top-1/2 left-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-xl border bg-card p-5 shadow-xl transition-[opacity,transform] duration-150 data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0">
          <AlertDialog.Title className="text-lg font-semibold">
            Delete user?
          </AlertDialog.Title>
          <AlertDialog.Description className="mt-2 text-sm leading-6 text-muted-foreground">
            You are about to delete <span className="font-medium text-foreground">{userEmail}</span>. This action cannot be undone.
          </AlertDialog.Description>
          <form action={deleteUserAction} className="mt-5 flex justify-end gap-3">
            <input name="userId" type="hidden" value={userId} />
            <AlertDialog.Close
              className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted"
              type="button"
            >
              Cancel
            </AlertDialog.Close>
            <button
              className="rounded-md bg-destructive px-3 py-2 text-sm font-medium text-white hover:bg-destructive/90"
              type="submit"
            >
              Delete user
            </button>
          </form>
        </AlertDialog.Popup>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
