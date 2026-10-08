"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { useRef, useState } from "react";

import {
  changeAutoSlugTitle,
  createAutoSlugState,
  overrideAutoSlug,
  publishedSlugChangeNeedsConfirmation,
  resetAutoSlug,
  type AutoSlugState,
} from "@/modules/legal/slugs";

type ServerAction = (formData: FormData) => void | Promise<void>;

type LegalFamilyOption = {
  id: string;
  title: string;
};

type InstrumentValues = {
  id?: string;
  title: string;
  shortTitle: string | null;
  slug: string;
  instrumentType: string;
  instrumentYear: string | null;
  provisionLabel: string;
  legalFamilyId: string | null;
};

export function LegalInstrumentForm({
  action,
  families,
  initialValues,
  selectedFamilyId,
  submitLabel,
  isPublished = false,
}: {
  action: ServerAction;
  families: LegalFamilyOption[];
  initialValues?: InstrumentValues;
  selectedFamilyId?: string;
  submitLabel: string;
  isPublished?: boolean;
}) {
  const [slugState, setSlugState] = useState<AutoSlugState>(() =>
    initialValues
      ? createAutoSlugState(initialValues.title, initialValues.slug)
      : createAutoSlugState(""),
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const allowConfirmedSubmit = useRef(false);
  const confirmationInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const originalSlug = initialValues?.slug ?? "";
  const needsPublishedSlugWarning = publishedSlugChangeNeedsConfirmation(
    isPublished,
    originalSlug,
    slugState.slug,
  );

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (needsPublishedSlugWarning && !allowConfirmedSubmit.current) {
      event.preventDefault();
      setConfirmOpen(true);
      return;
    }

    allowConfirmedSubmit.current = false;
  }

  function confirmPublishedSlugChange() {
    allowConfirmedSubmit.current = true;
    if (confirmationInputRef.current) {
      confirmationInputRef.current.value = "true";
    }
    setConfirmOpen(false);
    formRef.current?.requestSubmit();
  }

  function clearPublishedSlugConfirmation() {
    if (confirmationInputRef.current) {
      confirmationInputRef.current.value = "";
    }
  }

  return (
    <>
      <form
        action={action}
        className="grid gap-4"
        onSubmit={handleSubmit}
        ref={formRef}
      >
        {initialValues?.id ? (
          <input name="id" type="hidden" value={initialValues.id} />
        ) : null}
        <input
          name="confirmPublishedSlugChange"
          ref={confirmationInputRef}
          type="hidden"
        />
        <label className="grid gap-1.5 text-sm font-medium">
          Legal Family
          <select
            className="h-10 rounded-md border bg-background px-3"
            defaultValue={
              initialValues?.legalFamilyId ?? selectedFamilyId ?? ""
            }
            name="legalFamilyId"
          >
            <option value="">Standalone instrument</option>
            {families.map((family) => (
              <option key={family.id} value={family.id}>
                {family.title}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Instrument Title <span aria-hidden="true">*</span>
          <input
            className="h-10 rounded-md border bg-background px-3"
            name="title"
            onChange={(event) => {
              clearPublishedSlugConfirmation();
              setSlugState((state) =>
                changeAutoSlugTitle(state, event.target.value),
              );
            }}
            placeholder="Companies Act 2063"
            required
            value={slugState.title}
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Instrument type
          <select
            className="h-10 rounded-md border bg-background px-3"
            defaultValue={initialValues?.instrumentType ?? "ACT"}
            name="instrumentType"
          >
            <option value="ACT">Act</option>
            <option value="REGULATION">Regulation</option>
            <option value="RULE">Rule</option>
            <option value="DIRECTIVE">Directive</option>
          </select>
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Short title
          <input
            className="h-10 rounded-md border bg-background px-3"
            defaultValue={initialValues?.shortTitle ?? ""}
            name="shortTitle"
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Year
          <input
            className="h-10 rounded-md border bg-background px-3"
            defaultValue={initialValues?.instrumentYear ?? ""}
            name="instrumentYear"
          />
        </label>
        <label className="grid gap-1.5 text-sm font-medium">
          Provision label <span aria-hidden="true">*</span>
          <input
            className="h-10 rounded-md border bg-background px-3"
            defaultValue={initialValues?.provisionLabel ?? "Section"}
            name="provisionLabel"
            required
          />
        </label>
        <details className="rounded-md border p-3">
          <summary className="cursor-pointer text-sm font-medium">
            Advanced / URL settings
          </summary>
          <div className="mt-3 grid gap-2">
            <label className="grid gap-1.5 text-sm font-medium">
              URL Slug
              <input
                className="h-10 rounded-md border bg-background px-3"
                name="slug"
                onChange={(event) => {
                  clearPublishedSlugConfirmation();
                  setSlugState((state) =>
                    overrideAutoSlug(state, event.target.value),
                  );
                }}
                value={slugState.slug}
              />
            </label>
            <p className="text-xs text-muted-foreground">
              Generated from the instrument title. Adjust this only when a
              custom URL is needed.
            </p>
            {slugState.hasManualOverride ? (
              <button
                className="w-fit text-sm text-primary hover:underline"
                onClick={() => {
                  clearPublishedSlugConfirmation();
                  setSlugState((state) => resetAutoSlug(state));
                }}
                type="button"
              >
                Reset to generated slug
              </button>
            ) : null}
          </div>
        </details>
        <button
          className="w-fit rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/80"
          type="submit"
        >
          {submitLabel}
        </button>
      </form>

      <AlertDialog.Root onOpenChange={setConfirmOpen} open={confirmOpen}>
        <AlertDialog.Portal>
          <AlertDialog.Backdrop className="fixed inset-0 z-50 bg-foreground/30" />
          <AlertDialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <AlertDialog.Popup className="w-full max-w-md rounded-xl border bg-card p-5 shadow-xl">
              <AlertDialog.Title className="text-lg font-semibold">
                Change published URL?
              </AlertDialog.Title>
              <AlertDialog.Description className="mt-2 text-sm text-muted-foreground">
                Changing this URL slug may break bookmarks and external links
                pointing to the existing page. Are you sure you want to
                continue?
              </AlertDialog.Description>
              <div className="mt-5 flex justify-end gap-3">
                <AlertDialog.Close className="rounded-md border px-3 py-2 text-sm font-medium hover:bg-muted">
                  Cancel
                </AlertDialog.Close>
                <button
                  className="rounded-md bg-destructive px-3 py-2 text-sm font-medium text-white hover:bg-destructive/80"
                  onClick={confirmPublishedSlugChange}
                  type="button"
                >
                  Change URL
                </button>
              </div>
            </AlertDialog.Popup>
          </AlertDialog.Viewport>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  );
}
