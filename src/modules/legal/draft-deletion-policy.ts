export type DraftDeletionPolicyInput = {
  instrumentStatus: string;
  sections: readonly {
    status: string;
    currentPublishedRevisionId: string | null | undefined;
  }[];
  revisionStatuses: readonly string[];
  amendmentStatuses: readonly string[];
  editorNoteStatuses: readonly string[];
};

/**
 * Returns the user-safe reason an instrument cannot be physically deleted.
 * This deliberately treats any non-draft state as historical content so an
 * unknown state cannot make preservation safeguards less strict.
 */
export function getDraftDeletionBlockReason(
  input: DraftDeletionPolicyInput,
): string | null {
  if (input.instrumentStatus !== "DRAFT") {
    return "Published instruments cannot be deleted.";
  }
  if (
    input.sections.some(
      (section) =>
        section.status !== "DRAFT" || section.currentPublishedRevisionId,
    )
  ) {
    return "This instrument has published legal history and cannot be deleted.";
  }
  if (input.revisionStatuses.some((status) => status !== "DRAFT")) {
    return "This instrument has published legal history and cannot be deleted.";
  }
  if (input.amendmentStatuses.some((status) => status !== "DRAFT")) {
    return "This instrument has published amendment history and cannot be deleted.";
  }
  if (input.editorNoteStatuses.some((status) => status !== "DRAFT")) {
    return "This instrument has published editorial content and cannot be deleted.";
  }
  return null;
}

export function hasPublishedInstrumentHistory(
  input: DraftDeletionPolicyInput,
): boolean {
  return getDraftDeletionBlockReason(input) !== null;
}
