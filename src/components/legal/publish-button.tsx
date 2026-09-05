"use client";

import { useFormStatus } from "react-dom";

export function PublishButton() {
  const { pending } = useFormStatus();

  return (
    <button
      className="mt-3 rounded bg-destructive px-4 py-2 text-white disabled:cursor-not-allowed disabled:opacity-60"
      disabled={pending}
      onClick={(event) => {
        if (!window.confirm("Publish this revision? Once published, it becomes immutable and is the current legal text for this section.")) {
          event.preventDefault();
        }
      }}
      type="submit"
    >
      {pending ? "Publishing…" : "Publish revision"}
    </button>
  );
}
