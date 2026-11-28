"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { randomUUID } from "crypto";
import { redirect } from "next/navigation";
import { z } from "zod";

import { getCurrentPrincipal, requireAuthenticatedUser, requirePagePermission } from "@/modules/auth/access";
import {
  CommunityError,
  createCommunityAnswer,
  createCommunityComment,
  createCommunityQuestion,
  createCommunityReply,
  createCommunityReport,
  recordCommunityQuestionView,
  moderateCommunityContent,
  removeCommunityContent,
  saveReferenceDocument,
  toggleAnswerHelpful,
  toggleQuestionLike,
  toggleQuestionFollow,
  updateCommunityAnswer,
  updateCommunityProfile,
  updateCommunityQuestion,
  updateCommunityReply,
  voteCommunityResponse,
} from "@/modules/community/community";
import type { CommunityQuestionActionState } from "@/modules/community/question-action-state";

const uuid = z.string().uuid();
const contentTargetType = z.enum(["QUESTION", "ANSWER", "REPLY"]);
const safeReturnTo = z.string().startsWith("/").max(500);

function errorCode(error: unknown) {
  return error instanceof CommunityError ? error.code : "community-action-failed";
}

export async function quickCommunityCommentAction(input: { answerId?: string; body: string; questionId?: string }) {
  const principal = await getCurrentPrincipal();
  if (!principal) return { error: "Sign in to add a comment." };
  const data = z.object({
    answerId: uuid.optional(),
    body: z.string().trim().min(1).max(2000),
    questionId: uuid.optional(),
  }).refine((value) => Boolean(value.answerId) !== Boolean(value.questionId), {
    message: "Choose one Community post to comment on.",
  }).safeParse(input);
  if (!data.success) return { error: "Write a short comment before posting." };
  try {
    await createCommunityComment({ actorId: principal.id, ...data.data });
    revalidatePath("/community");
    revalidatePath("/community/questions/[question]", "page");
    return { ok: true };
  } catch (error) { return { error: errorCode(error) }; }
}

export async function toggleQuestionLikeAction(questionId: string) {
  const principal = await getCurrentPrincipal();
  if (!principal) return { error: "Sign in to like a question." };
  try { return await toggleQuestionLike(principal.id, uuid.parse(questionId)); }
  catch (error) { return { error: errorCode(error) }; }
}

export async function toggleQuestionFollowInlineAction(questionId: string) {
  const principal = await getCurrentPrincipal();
  if (!principal) return { error: "Sign in to follow a question." };
  try {
    const followed = await toggleQuestionFollow(principal.id, uuid.parse(questionId));
    revalidatePath("/my-community");
    revalidatePath("/community/questions/[question]", "page");
    return { followed };
  } catch (error) { return { error: errorCode(error) }; }
}

export async function voteCommunityResponseAction(input: { targetId: string; targetType: "ANSWER" | "REPLY"; value: -1 | 1 }) {
  const principal = await getCurrentPrincipal();
  if (!principal) return { error: "Sign in to vote." };
  try {
    const result = await voteCommunityResponse({ actorId: principal.id, targetId: uuid.parse(input.targetId), targetType: input.targetType, value: input.value });
    revalidatePath("/community/questions/[question]", "page");
    return result;
  }
  catch (error) { return { error: errorCode(error) }; }
}

export async function recordCommunityQuestionViewAction(questionId: string) {
  const parsedQuestionId = uuid.safeParse(questionId);
  if (!parsedQuestionId.success) return;
  const principal = await getCurrentPrincipal();
  const store = await cookies();
  const cookieName = "guardian-community-viewer";
  let viewerKey = principal ? `user:${principal.id}` : store.get(cookieName)?.value;
  if (!viewerKey) {
    viewerKey = `anon:${randomUUID()}`;
    store.set(cookieName, viewerKey, { httpOnly: true, maxAge: 60 * 60 * 24 * 30, sameSite: "lax" });
  }
  await recordCommunityQuestionView(parsedQuestionId.data, viewerKey);
}

function questionPostingMessage(code: string) {
  const messages: Record<string, string> = {
    "invalid-question-body": "Write a question before posting it.",
    "invalid-question-title": "Your question needs a little more text to create a useful preview.",
    "citation-target-not-found": "One of the selected legal sources is no longer available. Please choose it again.",
    "rate-limited": "You have posted several questions recently. Please wait a few minutes and try again.",
  };
  return messages[code] ?? "We could not post your question. Please try again.";
}

function actor(principal: Awaited<ReturnType<typeof requireAuthenticatedUser>>) {
  // Community editing is ownership-only. Moderation runs through its own
  // permission-guarded action below and never receives this actor object.
  return { id: principal.id };
}

function citationTargetIds(formData: FormData) {
  return formData.getAll("citationTargetIds").filter((value): value is string => typeof value === "string");
}

function tags(formData: FormData) {
  const values = formData.getAll("tags").filter((value): value is string => typeof value === "string");
  return values.flatMap((value) => value.split(","));
}

export async function createCommunityQuestionAction(
  _previousState: CommunityQuestionActionState,
  formData: FormData,
): Promise<CommunityQuestionActionState> {
  const principal = await getCurrentPrincipal();
  if (!principal) {
    return {
      message: "Sign in to post a Community question.",
      status: "error",
    };
  }
  const data = z.object({
    bodyJson: z.string().min(2).max(250_000),
  }).safeParse(Object.fromEntries(formData));
  if (!data.success) {
    return { message: "Write a question before posting it.", status: "error" };
  }
  try {
    const question = await createCommunityQuestion({
      actorId: principal.id,
      ...data.data,
      citationTargetIds: citationTargetIds(formData),
    });
    revalidatePath("/community", "layout");
    return {
      message: "Question posted successfully. Opening it now…",
      questionHref: `/community/questions/${question.slug}`,
      status: "success",
    };
  } catch (error) {
    return { message: questionPostingMessage(errorCode(error)), status: "error" };
  }
}

export async function updateCommunityQuestionAction(formData: FormData) {
  const principal = await requireAuthenticatedUser();
  const data = z.object({ bodyJson: z.string().min(2).max(250_000), categoryId: z.preprocess((value) => value === "" ? undefined : value, uuid.optional()), questionId: uuid, title: z.string().trim().min(12).max(300), returnTo: safeReturnTo }).safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/community?error=invalid-question");
  try {
    await updateCommunityQuestion({ actor: actor(principal), ...data.data, citationTargetIds: citationTargetIds(formData), tags: tags(formData) });
  } catch (error) {
    redirect(`${data.data.returnTo}?error=${errorCode(error)}`);
  }
  revalidatePath("/community", "layout");
  redirect(data.data.returnTo);
}

export async function createCommunityAnswerAction(formData: FormData) {
  const principal = await requireAuthenticatedUser();
  const data = z.object({ bodyJson: z.string().min(2).max(250_000), questionId: uuid, returnTo: safeReturnTo }).safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/community?error=invalid-answer");
  try {
    await createCommunityAnswer({ actorId: principal.id, ...data.data, citationTargetIds: citationTargetIds(formData) });
  } catch (error) {
    redirect(`${data.data.returnTo}?error=${errorCode(error)}`);
  }
  revalidatePath(data.data.returnTo);
  revalidatePath("/community");
  redirect(data.data.returnTo);
}

export async function updateCommunityAnswerAction(formData: FormData) {
  const principal = await requireAuthenticatedUser();
  const data = z.object({ answerId: uuid, bodyJson: z.string().min(2).max(250_000), returnTo: safeReturnTo }).safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/community?error=invalid-answer");
  try {
    await updateCommunityAnswer({ actor: actor(principal), ...data.data, citationTargetIds: citationTargetIds(formData) });
  } catch (error) {
    redirect(`${data.data.returnTo}?error=${errorCode(error)}`);
  }
  revalidatePath(data.data.returnTo);
  redirect(data.data.returnTo);
}

export async function createCommunityReplyAction(formData: FormData) {
  const principal = await requireAuthenticatedUser();
  const data = z.object({ answerId: uuid, bodyJson: z.string().min(2).max(250_000), replyToUserId: uuid.optional(), returnTo: safeReturnTo }).safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/community?error=invalid-reply");
  try {
    await createCommunityReply({ actorId: principal.id, ...data.data, citationTargetIds: citationTargetIds(formData) });
  } catch (error) {
    redirect(`${data.data.returnTo}?error=${errorCode(error)}`);
  }
  revalidatePath(data.data.returnTo);
  redirect(data.data.returnTo);
}

export async function updateCommunityReplyAction(formData: FormData) {
  const principal = await requireAuthenticatedUser();
  const data = z.object({ bodyJson: z.string().min(2).max(250_000), replyId: uuid, returnTo: safeReturnTo }).safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/community?error=invalid-reply");
  try {
    await updateCommunityReply({ actor: actor(principal), ...data.data, citationTargetIds: citationTargetIds(formData) });
  } catch (error) {
    redirect(`${data.data.returnTo}?error=${errorCode(error)}`);
  }
  revalidatePath(data.data.returnTo);
  redirect(data.data.returnTo);
}

export async function removeCommunityContentAction(formData: FormData) {
  const principal = await requireAuthenticatedUser();
  const data = z.object({ returnTo: safeReturnTo, targetId: uuid, targetType: contentTargetType }).safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/community?error=invalid-content");
  try {
    await removeCommunityContent({ actor: actor(principal), targetId: data.data.targetId, targetType: data.data.targetType });
  } catch (error) {
    redirect(`${data.data.returnTo}?error=${errorCode(error)}`);
  }
  revalidatePath("/community", "layout");
  redirect(data.data.returnTo);
}

export async function toggleHelpfulAction(formData: FormData) {
  const principal = await requireAuthenticatedUser();
  const data = z.object({ answerId: uuid, returnTo: safeReturnTo }).safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/community?error=invalid-vote");
  try {
    await toggleAnswerHelpful(principal.id, data.data.answerId);
  } catch (error) {
    redirect(`${data.data.returnTo}?error=${errorCode(error)}`);
  }
  revalidatePath(data.data.returnTo);
  redirect(data.data.returnTo);
}

export async function toggleFollowAction(formData: FormData) {
  const principal = await requireAuthenticatedUser();
  const data = z.object({ questionId: uuid, returnTo: safeReturnTo }).safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/community?error=invalid-follow");
  try {
    await toggleQuestionFollow(principal.id, data.data.questionId);
  } catch (error) {
    redirect(`${data.data.returnTo}?error=${errorCode(error)}`);
  }
  revalidatePath("/my-community");
  revalidatePath(data.data.returnTo);
  redirect(data.data.returnTo);
}

export async function reportCommunityContentAction(formData: FormData) {
  const principal = await requireAuthenticatedUser();
  const data = z.object({ details: z.string().trim().max(2000).optional(), reason: z.string().trim().max(48), returnTo: safeReturnTo, targetId: uuid, targetType: contentTargetType }).safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/community?error=invalid-report");
  try {
    await createCommunityReport({ actorId: principal.id, ...data.data });
  } catch (error) {
    redirect(`${data.data.returnTo}?error=${errorCode(error)}`);
  }
  redirect(`${data.data.returnTo}?message=report-received`);
}

export async function moderateCommunityContentAction(formData: FormData) {
  const principal = await requirePagePermission("community:moderate");
  const data = z.object({ action: z.enum(["HIDE", "RESTORE", "REMOVE"]), reason: z.string().trim().min(3).max(2000), reportId: uuid.optional(), targetId: uuid, targetType: contentTargetType }).safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/admin/community?error=invalid-moderation-action");
  try {
    await moderateCommunityContent({ moderatorId: principal.id, ...data.data });
  } catch (error) {
    redirect(`/admin/community?error=${errorCode(error)}`);
  }
  revalidatePath("/admin/community");
  revalidatePath("/community", "layout");
  redirect("/admin/community?message=moderation-saved");
}

export async function saveReferenceDocumentAction(formData: FormData) {
  const principal = await requirePagePermission("community:manage-reference-documents");
  const data = z.object({
    description: z.string().trim().max(3000).optional(),
    documentType: z.string().trim().min(2).max(64),
    effectiveDate: z.coerce.date().optional(),
    id: uuid.optional(),
    issueDate: z.coerce.date().optional(),
    issuingAuthority: z.string().trim().min(2).max(255),
    officialUrl: z.string().trim().url().max(2000).optional().or(z.literal("")),
    referenceNumber: z.string().trim().max(160).optional(),
    status: z.enum(["DRAFT", "PUBLISHED"]),
    title: z.string().trim().min(3).max(500),
  }).safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/admin/community/references?error=invalid-reference-document");
  try {
    await saveReferenceDocument({
      ...data.data,
      actorId: principal.id,
      officialUrl: data.data.officialUrl || undefined,
    });
  } catch (error) {
    redirect(`/admin/community/references?error=${errorCode(error)}`);
  }
  revalidatePath("/community/references");
  revalidatePath("/admin/community/references");
  redirect("/admin/community/references?message=reference-saved");
}

export async function updateCommunityProfileAction(formData: FormData) {
  const principal = await requirePagePermission("community:manage-profiles");
  const data = z.object({ expertise: z.string().trim().max(1000).optional(), profession: z.string().trim().max(120).optional(), publicBio: z.string().trim().max(2000).optional(), userId: uuid, verified: z.enum(["true", "false"]) }).safeParse(Object.fromEntries(formData));
  if (!data.success) redirect("/admin/community/profiles?error=invalid-profile");
  try {
    await updateCommunityProfile({
      actorId: principal.id,
      expertise: data.data.expertise?.split(",") ?? [],
      profession: data.data.profession,
      publicBio: data.data.publicBio,
      userId: data.data.userId,
      verified: data.data.verified === "true",
    });
  } catch (error) {
    redirect(`/admin/community/profiles?error=${errorCode(error)}`);
  }
  revalidatePath("/admin/community/profiles");
  revalidatePath(`/community/users/${data.data.userId}`);
  redirect("/admin/community/profiles?message=profile-saved");
}
