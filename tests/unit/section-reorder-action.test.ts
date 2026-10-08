import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  parseSectionPosition: vi.fn(),
  redirect: vi.fn(),
  requirePagePermission: vi.fn(),
  revalidatePath: vi.fn(),
  permanentlyDeleteSection: vi.fn(),
  deleteEmptyChapter: vi.fn(),
  updateChapter: vi.fn(),
  updateSection: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: mocks.redirect }));
vi.mock("@/modules/auth/access", () => ({
  requirePagePermission: mocks.requirePagePermission,
}));
vi.mock("@/modules/legal/amendments", () => ({
  createSectionLink: vi.fn(),
  removeSectionLink: vi.fn(),
  updateSectionLink: vi.fn(),
}));
vi.mock("@/modules/legal/editor-notes", () => ({
  createEditorNote: vi.fn(),
  deleteEditorNote: vi.fn(),
  publishEditorNote: vi.fn(),
  updateEditorNote: vi.fn(),
}));
vi.mock("@/modules/legal/content", () => ({
  bulkPublishDrafts: vi.fn(),
  createChapter: vi.fn(),
  createLaw: vi.fn(),
  createSection: vi.fn(),
  permanentlyDeleteSection: mocks.permanentlyDeleteSection,
  deleteEmptyChapter: mocks.deleteEmptyChapter,
  deleteLawInstrument: vi.fn(),
  ensureEditableDraft: vi.fn(),
  publishDraft: vi.fn(),
  saveDraft: vi.fn(),
  updateChapter: mocks.updateChapter,
  updateLaw: vi.fn(),
  updateSection: mocks.updateSection,
}));
vi.mock("@/modules/legal/instrument-deletion-policy", () => ({
  InstrumentDeletionError: class InstrumentDeletionError extends Error {},
}));
vi.mock("@/modules/legal/content-deletion-policy", () => ({
  LegalContentDeletionError: class LegalContentDeletionError extends Error {},
  PermanentSectionDeletionError: class PermanentSectionDeletionError extends Error {},
}));
vi.mock("@/modules/legal/revision-classification", () => ({
  revisionReasons: ["CORRECTION"],
}));
vi.mock("@/modules/legal/section-repositioning", () => ({
  parseSectionPosition: mocks.parseSectionPosition,
}));
vi.mock("@/modules/legal/slugs", () => ({
  createUrlSlug: vi.fn(),
  isValidUrlSlug: vi.fn(),
}));

import {
  chapterAction,
  deleteSectionAction,
  updateSectionAction,
} from "@/app/admin/laws/actions";

const lawId = "11111111-1111-4111-8111-111111111111";
const sectionId = "22222222-2222-4222-8222-222222222222";
const authenticatedUserId = "33333333-3333-4333-8333-333333333333";
const spoofedUserId = "44444444-4444-4444-8444-444444444444";

function sectionUpdateForm() {
  const formData = new FormData();
  formData.set("lawId", lawId);
  formData.set("id", sectionId);
  formData.set("sectionNumber", "7");
  formData.set("title", "Section seven");
  formData.set("position", "KEEP");
  return formData;
}

function chapterUpdateForm() {
  const formData = new FormData();
  formData.set("lawId", lawId);
  formData.set("id", "55555555-5555-4555-8555-555555555555");
  formData.set("chapterNumber", "4");
  formData.set("title", "Management and Administration of Company");
  formData.set("sortOrder", "4");
  return formData;
}

function sectionDeletionForm() {
  const formData = new FormData();
  formData.set("lawId", lawId);
  formData.set("sectionId", sectionId);
  return formData;
}

describe("updateSectionAction attribution and authorization", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    mocks.parseSectionPosition.mockReturnValue({ kind: "KEEP" });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("uses the authenticated principal for audit attribution and ignores a spoofed client user ID", async () => {
    mocks.requirePagePermission.mockResolvedValue({ id: authenticatedUserId });
    const formData = sectionUpdateForm();
    formData.set("user_id", spoofedUserId);
    formData.set("userId", spoofedUserId);

    await updateSectionAction(formData);

    expect(mocks.requirePagePermission).toHaveBeenCalledWith("laws:manage");
    expect(mocks.updateSection).toHaveBeenCalledWith(
      expect.objectContaining({
        id: sectionId,
        lawId,
        changedByUserId: authenticatedUserId,
      }),
    );
    const updateInput = mocks.updateSection.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(updateInput).not.toHaveProperty("user_id");
    expect(updateInput).not.toHaveProperty("userId");
    expect(updateInput.changedByUserId).not.toBe(spoofedUserId);
  });

  it("rejects an unauthorized direct server-action attempt before updating a section", async () => {
    mocks.requirePagePermission.mockRejectedValue(
      new Error("Unauthorized"),
    );

    await expect(updateSectionAction(sectionUpdateForm())).rejects.toThrow(
      "Unauthorized",
    );

    expect(mocks.updateSection).not.toHaveBeenCalled();
  });

  it("updates the existing chapter under the authenticated actor without recreating it", async () => {
    mocks.requirePagePermission.mockResolvedValue({ id: authenticatedUserId });

    await chapterAction(chapterUpdateForm());

    expect(mocks.updateChapter).toHaveBeenCalledWith({
      chapterNumber: "4",
      id: "55555555-5555-4555-8555-555555555555",
      lawId,
      sortOrder: 4,
      title: "Management and Administration of Company",
      userId: authenticatedUserId,
    });
  });

  it("redirects a failed chapter update with a stable safe error code", async () => {
    mocks.requirePagePermission.mockResolvedValue({ id: authenticatedUserId });
    const rawDatabaseError = new Error(
      "Failed query: insert into section_reorder_audit_events values ('secret')",
    );
    mocks.updateChapter.mockRejectedValue(rawDatabaseError);
    const redirectSignal = new Error("redirect");
    mocks.redirect.mockImplementationOnce(() => {
      throw redirectSignal;
    });

    await expect(chapterAction(chapterUpdateForm())).rejects.toBe(redirectSignal);

    const redirectUrl = mocks.redirect.mock.calls[0]?.[0] as string;
    expect(redirectUrl).toBe(`/admin/laws/${lawId}?error=chapter-update-failed`);
    expect(redirectUrl).not.toContain(rawDatabaseError.message);
  });

  it("redirects a failed section reorder without exposing its database error", async () => {
    mocks.requirePagePermission.mockResolvedValue({ id: authenticatedUserId });
    mocks.updateSection.mockRejectedValue(
      new Error("Failed query: insert into section_reorder_audit_events"),
    );
    const redirectSignal = new Error("redirect");
    mocks.redirect.mockImplementationOnce(() => {
      throw redirectSignal;
    });

    await expect(updateSectionAction(sectionUpdateForm())).rejects.toBe(redirectSignal);

    expect(mocks.redirect).toHaveBeenCalledWith(
      `/admin/laws/${lawId}?section=${sectionId}&error=section-update-failed`,
    );
  });

  it("rejects an unauthorized direct request before deleting a section", async () => {
    mocks.requirePagePermission.mockRejectedValue(new Error("Unauthorized"));

    await expect(deleteSectionAction(sectionDeletionForm())).rejects.toThrow(
      "Unauthorized",
    );

    expect(mocks.permanentlyDeleteSection).not.toHaveBeenCalled();
  });

  it("uses the authenticated actor and preserves the server-side deletion confirmation fields", async () => {
    mocks.requirePagePermission.mockResolvedValue({
      id: authenticatedUserId,
      permissions: ["laws:manage"],
      roles: ["super-admin"],
    });
    const formData = sectionDeletionForm();
    formData.set("deletionReason", "Superseded legal content");
    formData.set("publishedDeletionConfirmation", "DELETE");

    await deleteSectionAction(formData);

    expect(mocks.permanentlyDeleteSection).toHaveBeenCalledWith({
      actor: { permissions: ["laws:manage"], roles: ["super-admin"] },
      deletionReason: "Superseded legal content",
      lawId,
      publishedDeletionConfirmation: "DELETE",
      sectionId,
      userId: authenticatedUserId,
    });
  });
});
