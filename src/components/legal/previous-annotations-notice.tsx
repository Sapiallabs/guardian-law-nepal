"use client";

import Link from "next/link";

import { deletePreviousAnnotationsAction } from "@/app/laws/actions";

export function PreviousAnnotationsNotice({
  annotationCount,
  currentRevisionId,
  reviewHref,
  sectionId,
}: {
  annotationCount: number;
  currentRevisionId: string;
  reviewHref: string;
  sectionId: string;
}) {
  return (
    <section className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950">
      <p className="font-medium">
        This section has been revised since you added highlights or comments.
      </p>
      <p className="mt-1 text-amber-900">
        Your previous annotations are preserved on the earlier version.
      </p>
      <div className="mt-3 flex flex-wrap gap-3">
        <Link className="text-primary underline" href={reviewHref}>
          Review previous annotations ({annotationCount})
        </Link>
        <a className="text-primary underline" href="#legal-reader-content">
          Add new annotation
        </a>
        <form
          action={deletePreviousAnnotationsAction}
          onSubmit={(event) => {
            if (
              !window.confirm(
                "Delete your annotations from earlier revisions? Current legal text and revision history will not be changed.",
              )
            ) {
              event.preventDefault();
            }
          }}
        >
          <input name="sectionId" type="hidden" value={sectionId} />
          <input name="currentRevisionId" type="hidden" value={currentRevisionId} />
          <button className="text-destructive underline" type="submit">
            Delete previous annotations
          </button>
        </form>
      </div>
    </section>
  );
}
