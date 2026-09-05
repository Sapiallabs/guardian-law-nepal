export const revisionReasons = [
  "INITIAL",
  "LEGAL_CHANGE",
  "CORRECTION",
] as const;

export type RevisionReason = (typeof revisionReasons)[number];

export function resolveRevisionReason(input: {
  hasCurrentPublishedRevision: boolean;
  requestedReason?: RevisionReason;
  amendmentLinked: boolean;
}): RevisionReason {
  if (!input.hasCurrentPublishedRevision) return "INITIAL";
  if (input.amendmentLinked) return "LEGAL_CHANGE";
  if (!input.requestedReason) {
    throw new Error("Choose whether this new revision is a legal amendment or a correction only.");
  }
  if (input.requestedReason === "INITIAL") {
    throw new Error("Only a section's first publication can be an initial publication.");
  }
  return input.requestedReason;
}

export function readerChangeSummary(legalChangeCount: number) {
  return legalChangeCount === 0
    ? "No amendments till date"
    : "Amendment history";
}
