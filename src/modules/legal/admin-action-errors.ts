const adminLawActionErrorMessages = {
  "bulk-publication-failed": "Bulk publication failed. No sections were published.",
  "chapter-create-failed": "Chapter could not be created.",
  "chapter-delete-failed": "Chapter could not be deleted.",
  "chapter-has-dependent-records": "This chapter cannot be deleted because dependent legal records exist.",
  "chapter-has-sections": "This chapter cannot be deleted because it contains sections. Move or safely delete the sections first.",
  "chapter-not-found": "The selected chapter was not found.",
  "chapter-update-failed": "Chapter could not be updated.",
  "draft-save-failed": "Draft could not be saved.",
  "edit-start-failed": "A draft could not be opened for editing.",
  "invalid-section-position": "Invalid section position.",
  "invalid-slug": "Enter an instrument title or a valid URL slug using letters, numbers, and hyphens.",
  "publication-failed": "Publication failed.",
  "published-slug-confirmation": "Confirm the published URL change before saving a new slug.",
  "section-create-failed": "Section could not be created.",
  "section-delete-failed": "Section could not be deleted.",
  "section-delete-not-authorized": "You are not authorized to delete this section.",
  "section-deletion-reason-required": "Enter a reason before deleting a published section.",
  "section-has-amendment-actions": "Section cannot be deleted because it is referenced by an amendment.",
  "section-has-annotations": "Section cannot be deleted because it has annotations.",
  "section-has-bookmarks": "Section cannot be deleted because it has bookmarks.",
  "section-has-dependent-records": "Section cannot be deleted because dependent legal records exist.",
  "section-has-editor-notes": "Section cannot be deleted because it has Editor's Notes.",
  "section-has-published-revision-history": "Section cannot be deleted because it has published revision history.",
  "section-has-recent-views": "Section cannot be deleted because it has recent viewing records.",
  "section-has-related-provision-links": "Section cannot be deleted because it has related provision links.",
  "section-not-found": "The selected section was not found.",
  "section-not-unused-draft": "Section cannot be deleted because it is not an unused draft.",
  "section-published-delete-requires-super-admin": "Only a Super Admin can permanently delete a published section.",
  "section-published-deletion-confirmation-required": "Type DELETE to permanently delete this published section.",
  "section-link-create-failed": "Related provision could not be added.",
  "section-link-delete-failed": "Related provision could not be removed.",
  "section-link-update-failed": "Related provision could not be saved.",
  "section-update-failed": "Section could not be updated.",
  "duplicate-slug": "That URL slug is already in use. Choose a different URL slug.",
} as const;

/**
 * Converts the stable error code returned by an administrative server action
 * into browser-safe copy. Unknown query values deliberately never echo back
 * to the page, because old links and database errors are untrusted input.
 */
export function getAdminLawActionErrorMessage(value: unknown) {
  if (typeof value !== "string" || !value) return null;

  return (
    adminLawActionErrorMessages[
      value as keyof typeof adminLawActionErrorMessages
    ] ?? "The request could not be completed."
  );
}
