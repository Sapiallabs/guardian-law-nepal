"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePagePermission } from "@/modules/auth/access";
import { createLegalFamily, updateLegalFamily } from "@/modules/legal/families";
export async function createLegalFamilyAction(formData: FormData) { const principal = await requirePagePermission("laws:manage"); const data = z.object({ title: z.string().trim().min(2), slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), description: z.string().trim().optional() }).parse(Object.fromEntries(formData)); await createLegalFamily({ ...data, userId: principal.id }); redirect("/admin/families"); }
export async function updateLegalFamilyAction(formData: FormData) { const principal = await requirePagePermission("laws:manage"); const data = z.object({ id: z.string().uuid(), title: z.string().trim().min(2), slug: z.string().trim().toLowerCase().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/), description: z.string().trim().optional() }).parse(Object.fromEntries(formData)); await updateLegalFamily({ ...data, userId: principal.id }); redirect("/admin/families"); }
