"use client";

import { useFormStatus } from "react-dom";

import { publishDraftActionClassName } from "./draft-action-styles";

export function PublishButton() {
  const { pending } = useFormStatus();

  return (
    <button
      aria-label="Publish"
      className={`mt-3 ${publishDraftActionClassName}`}
      disabled={pending}
      onClick={(event) => {
        if (!window.confirm("Publish? Once published, this revision becomes immutable and current for this section.")) {
          event.preventDefault();
        }
      }}
      type="submit"
    >
      {pending ? "Publishing…" : "Publish"}
    </button>
  );
}
