export type SectionDeletionPolicyInput = {
  currentPublishedRevisionId: string | null | undefined;
  hasAmendmentActions: boolean;
  hasAnnotations: boolean;
  hasBookmarks: boolean;
  hasEditorNotes: boolean;
  hasRecentViews: boolean;
  hasRelatedProvisionLinks: boolean;
  revisionStatuses: readonly string[];
  sectionStatus: string;
};

export type ChapterDeletionPolicyInput = {
  hasAmendmentActions: boolean;
  sectionCount: number;
};

export const legalContentDeletionErrorCodes = [
  "chapter-has-dependent-records",
  "chapter-has-sections",
  "chapter-not-found",
  "section-has-amendment-actions",
  "section-has-annotations",
  "section-has-bookmarks",
  "section-has-dependent-records",
  "section-has-editor-notes",
  "section-has-published-revision-history",
  "section-has-recent-views",
  "section-has-related-provision-links",
  "section-not-found",
  "section-not-unused-draft",
] as const;

export type LegalContentDeletionErrorCode =
  (typeof legalContentDeletionErrorCodes)[number];

export class LegalContentDeletionError extends Error {
  constructor(public readonly code: LegalContentDeletionErrorCode) {
    super(code);
    this.name = "LegalContentDeletionError";
  }
}

export const permanentSectionDeletionErrorCodes = [
  "section-delete-not-authorized",
  "section-deletion-reason-required",
  "section-published-delete-requires-super-admin",
  "section-published-deletion-confirmation-required",
] as const;

export type PermanentSectionDeletionErrorCode =
  (typeof permanentSectionDeletionErrorCodes)[number];

export class PermanentSectionDeletionError extends Error {
  constructor(public readonly code: PermanentSectionDeletionErrorCode) {
    super(code);
    this.name = "PermanentSectionDeletionError";
  }
}

export type PermanentSectionDeletionActor = {
  permissions: readonly string[];
  roles: readonly string[];
};

/**
 * The permanent-deletion action is deliberately stricter only when a section
 * has legal history. Server actions pass the freshly loaded principal here so
 * a rendered control is never treated as an authorization boundary.
 */
export function getPermanentSectionDeletionAuthorizationError(input: {
  actor: PermanentSectionDeletionActor;
  deletionReason?: string | null;
  hasPublishedHistory: boolean;
  publishedDeletionConfirmation?: string | null;
}): PermanentSectionDeletionErrorCode | null {
  if (!hasPermission(input.actor.permissions, "laws:manage")) {
    return "section-delete-not-authorized";
  }
  if (!input.hasPublishedHistory) return null;
  if (!input.actor.roles.includes(ROLE_KEYS.superAdmin)) {
    return "section-published-delete-requires-super-admin";
  }
  if (!input.deletionReason?.trim()) {
    return "section-deletion-reason-required";
  }
  if (input.publishedDeletionConfirmation !== "DELETE") {
    return "section-published-deletion-confirmation-required";
  }
  return null;
}

/**
 * A section cleanup is deliberately more restrictive than ordinary draft
 * editing. Anything other than a single, unpublished draft revision is legal
 * history and must remain available through the amendment/repeal workflow.
 */
export function getSectionDeletionBlockReason(
  input: SectionDeletionPolicyInput,
): LegalContentDeletionErrorCode | null {
  if (
    input.sectionStatus !== "DRAFT" ||
    input.currentPublishedRevisionId ||
    input.revisionStatuses.some((status) => status !== "DRAFT")
  ) {
    return "section-has-published-revision-history";
  }

  if (input.revisionStatuses.length !== 1) {
    return "section-not-unused-draft";
  }

  if (input.hasAmendmentActions) return "section-has-amendment-actions";
  if (input.hasAnnotations) return "section-has-annotations";
  if (input.hasBookmarks) return "section-has-bookmarks";
  if (input.hasEditorNotes) return "section-has-editor-notes";
  if (input.hasRecentViews) return "section-has-recent-views";
  if (input.hasRelatedProvisionLinks) {
    return "section-has-related-provision-links";
  }

  return null;
}

export function getChapterDeletionBlockReason(
  input: ChapterDeletionPolicyInput,
): LegalContentDeletionErrorCode | null {
  if (input.sectionCount > 0) return "chapter-has-sections";
  if (input.hasAmendmentActions) return "chapter-has-dependent-records";
  return null;
}
import { hasPermission, ROLE_KEYS } from "@/modules/auth/rbac";

