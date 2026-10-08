"use client";

import { useState } from "react";

import {
  changeAutoSlugTitle,
  createAutoSlugState,
  overrideAutoSlug,
  resetAutoSlug,
  type AutoSlugState,
} from "@/modules/legal/slugs";

type FamilyValues = {
  id?: string;
  title: string;
  slug: string;
  description: string | null;
};

type ServerAction = (formData: FormData) => void | Promise<void>;

export function LegalFamilyForm({
  action,
  initialValues,
  submitLabel,
}: {
  action: ServerAction;
  initialValues?: FamilyValues;
  submitLabel: string;
}) {
  const [slugState, setSlugState] = useState<AutoSlugState>(() =>
    initialValues
      ? createAutoSlugState(initialValues.title, initialValues.slug)
      : createAutoSlugState(""),
  );

  return (
    <form action={action} className="grid gap-4">
      {initialValues?.id ? (
        <input name="id" type="hidden" value={initialValues.id} />
      ) : null}
      <label className="grid gap-1.5 text-sm font-medium">
        Family Title <span aria-hidden="true">*</span>
        <input
          className="h-10 rounded-md border bg-background px-3"
          name="title"
          onChange={(event) =>
            setSlugState((state) =>
              changeAutoSlugTitle(state, event.target.value),
            )
          }
          placeholder="Companies Act"
          required
          value={slugState.title}
        />
      </label>
      <label className="grid gap-1.5 text-sm font-medium">
        Description
        <textarea
          className="min-h-28 rounded-md border bg-background px-3 py-2"
          defaultValue={initialValues?.description ?? ""}
          name="description"
          placeholder="Optional description"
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
              onChange={(event) =>
                setSlugState((state) =>
                  overrideAutoSlug(state, event.target.value),
                )
              }
              value={slugState.slug}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Generated from the title. Adjust this only when a custom URL is
            needed.
          </p>
          {slugState.hasManualOverride ? (
            <button
              className="w-fit text-sm text-primary hover:underline"
              onClick={() => setSlugState((state) => resetAutoSlug(state))}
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
  );
}
