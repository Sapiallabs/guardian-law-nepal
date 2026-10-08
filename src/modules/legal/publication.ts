import { amendmentCitationValidationError } from "./citations";

export type PublicationCandidate = {
  sectionId: string;
  revisionSectionId: string;
  status: string;
  contentJson: unknown;
  contentText: string;
};

export function publicationValidationError(candidate: PublicationCandidate): string | null {
  if (candidate.sectionId !== candidate.revisionSectionId) return "Draft does not belong to this section.";
  if (candidate.status !== "DRAFT") return "Only drafts can be published.";
  if (!isRichTextDocument(candidate.contentJson)) return "Legal content is invalid.";
  if (!candidate.contentText.trim()) return "Legal text cannot be empty.";
  const citationError = amendmentCitationValidationError(candidate.contentJson);
  if (citationError) return citationError;
  return null;
}

function isRichTextDocument(value: unknown): value is { type: "doc"; content: unknown[] } {
  return Boolean(value) && typeof value === "object" && (value as { type?: unknown }).type === "doc" && Array.isArray((value as { content?: unknown }).content);
}
