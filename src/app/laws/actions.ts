"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePagePermission } from "@/modules/auth/access";
import { addAnnotationComment, createAnnotation, deleteUserAnnotation, deleteUserAnnotationComment, toggleBookmark, updateUserAnnotationComment } from "@/modules/legal/workspace";

const uuid = z.string().uuid();
async function reader() { return requirePagePermission("law:read-published"); }
export async function createAnnotationAction(formData: FormData) { const principal = await reader(); const data = z.object({ sectionId: uuid, revisionId: uuid, selectedText: z.string().trim().min(1).max(5000), start: z.coerce.number().int().min(0), end: z.coerce.number().int().positive(), noteContent: z.string().trim().max(4000).optional() }).safeParse(Object.fromEntries(formData)); if (!data.success || data.data.end <= data.data.start) return; await createAnnotation({ userId: principal.id, ...data.data, anchor: { start: data.data.start, end: data.data.end } }); revalidatePath("/laws", "layout"); }
export async function addAnnotationCommentAction(formData: FormData) { const principal = await reader(); const data = z.object({ annotationId: uuid, commentContent: z.string().trim().min(1).max(4000) }).safeParse(Object.fromEntries(formData)); if (!data.success) return; await addAnnotationComment(principal.id, data.data.annotationId, data.data.commentContent); revalidatePath("/laws", "layout"); }
export async function updateAnnotationAction(formData: FormData) { const principal = await reader(); const data = z.object({ commentId: uuid, noteContent: z.string().trim().max(4000) }).safeParse(Object.fromEntries(formData)); if (!data.success) return; await updateUserAnnotationComment(principal.id, data.data.commentId, data.data.noteContent); revalidatePath("/laws", "layout"); }
export async function deleteAnnotationCommentAction(formData: FormData) { const principal = await reader(); const data = z.object({ commentId: uuid }).safeParse(Object.fromEntries(formData)); if (!data.success) return; await deleteUserAnnotationComment(principal.id, data.data.commentId); revalidatePath("/laws", "layout"); }
export async function deleteAnnotationAction(formData: FormData) { const principal = await reader(); const data = z.object({ annotationId: uuid }).safeParse(Object.fromEntries(formData)); if (!data.success) return; await deleteUserAnnotation(principal.id, data.data.annotationId); revalidatePath("/laws", "layout"); }
export async function toggleBookmarkAction(formData: FormData) { const principal = await reader(); const data = z.object({ sectionId: uuid, returnTo: z.string().startsWith("/").max(500) }).safeParse(Object.fromEntries(formData)); if (!data.success) return; await toggleBookmark(principal.id, data.data.sectionId); revalidatePath("/dashboard"); revalidatePath(data.data.returnTo); redirect(data.data.returnTo); }
