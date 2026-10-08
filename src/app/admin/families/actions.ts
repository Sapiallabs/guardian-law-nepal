"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requirePagePermission } from "@/modules/auth/access";
import {
  createLegalFamily,
  updateLegalFamily,
} from "@/modules/legal/families";
import { createUrlSlug, isValidUrlSlug } from "@/modules/legal/slugs";

const familyFields = z.object({
  title: z.string().trim().min(2).max(500),
  slug: z.string().optional(),
  description: z.string().trim().max(5_000).optional(),
});

function resolveSlug(title: string, suppliedSlug?: string) {
  const slug = createUrlSlug(suppliedSlug?.trim() || title);
  return slug && slug.length <= 255 && isValidUrlSlug(slug) ? slug : null;
}

function actionErrorCode(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  return /URL slug|duplicate|ER_DUP_ENTRY/i.test(message)
    ? "duplicate-slug"
    : "save-failed";
}

export async function createLegalFamilyAction(formData: FormData) {
  const principal = await requirePagePermission("laws:manage");
  const parsed = familyFields.safeParse(Object.fromEntries(formData));
  const slug = parsed.success ? resolveSlug(parsed.data.title, parsed.data.slug) : null;

  if (!parsed.success || !slug) {
    redirect("/admin/families?error=invalid-slug");
  }

  try {
    await createLegalFamily({
      ...parsed.data,
      slug,
      userId: principal.id,
    });
  } catch (error) {
    redirect(`/admin/families?error=${actionErrorCode(error)}`);
  }

  revalidatePath("/admin/families");
  revalidatePath("/admin/laws");
  revalidatePath("/laws");
  redirect("/admin/families?message=family-created");
}

export async function updateLegalFamilyAction(formData: FormData) {
  const principal = await requirePagePermission("laws:manage");
  const parsed = familyFields
    .extend({ id: z.string().uuid() })
    .safeParse(Object.fromEntries(formData));
  const slug = parsed.success ? resolveSlug(parsed.data.title, parsed.data.slug) : null;

  if (!parsed.success || !slug) {
    redirect("/admin/families?error=invalid-slug");
  }

  try {
    await updateLegalFamily({
      ...parsed.data,
      slug,
      userId: principal.id,
    });
  } catch (error) {
    redirect(`/admin/families?error=${actionErrorCode(error)}`);
  }

  revalidatePath("/admin/families");
  revalidatePath("/admin/laws");
  revalidatePath("/laws");
  redirect("/admin/families?message=family-saved");
}
