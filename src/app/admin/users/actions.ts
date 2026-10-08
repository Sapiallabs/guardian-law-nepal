"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePagePermission, requireSuperAdmin } from "@/modules/auth/access";
import { changeManagedUserRole, createManagedUser, deleteManagedUser } from "@/modules/auth/users";
import { UserDeletionError } from "@/modules/auth/user-deletion-policy";

const roleSchema = z.string().trim().min(1).max(160);
const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email(),
  password: z.string().min(12).max(128),
  role: roleSchema,
});

export async function createUserAction(formData: FormData) {
  await requirePagePermission("users:manage");
  const parsed = createUserSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/admin/users?error=invalid-user");
  try {
    await createManagedUser({ ...parsed.data, email: parsed.data.email.toLowerCase() });
  } catch {
    redirect("/admin/users?error=create-failed");
  }
  revalidatePath("/admin/users");
  redirect("/admin/users?message=user-created");
}

export async function changeUserRoleAction(formData: FormData) {
  await requirePagePermission("users:manage");
  const parsed = z.object({ userId: z.string().uuid(), role: roleSchema }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) redirect("/admin/users?error=invalid-role");
  try {
    await changeManagedUserRole(parsed.data.userId, parsed.data.role);
  } catch (error) {
    const message = error instanceof Error && error.message.includes("At least one") ? "last-admin" : "role-failed";
    redirect(`/admin/users?error=${message}`);
  }
  revalidatePath("/admin/users");
  redirect("/admin/users?message=role-updated");
}

export async function deleteUserAction(formData: FormData) {
  const principal = await requireSuperAdmin();
  const parsed = z.object({ userId: z.string().uuid() }).safeParse(
    Object.fromEntries(formData),
  );
  if (!parsed.success) redirect("/admin/users?error=invalid-user");

  try {
    await deleteManagedUser({ userId: parsed.data.userId, actor: principal });
  } catch (error) {
    const message = error instanceof UserDeletionError
      ? error.code
      : "delete-failed";
    redirect(`/admin/users?error=${message}`);
  }

  revalidatePath("/admin/users");
  redirect("/admin/users?message=user-deleted");
}
