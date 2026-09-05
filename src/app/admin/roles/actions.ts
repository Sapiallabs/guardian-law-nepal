"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePagePermission } from "@/modules/auth/access";
import { createCustomRole, replaceRolePermissions, updateRole } from "@/modules/auth/roles";
const base = z.object({ name: z.string().trim().min(2).max(100), description: z.string().trim().min(2).max(500), permissionIds: z.array(z.string().uuid()).default([]) });
export async function createRoleAction(formData: FormData) { await requirePagePermission("roles:manage"); const d = base.parse({ name: formData.get("name"), description: formData.get("description"), permissionIds: formData.getAll("permissionIds") }); const role = await createCustomRole(d); redirect(`/admin/roles/${role.id}`); }
export async function updateRoleAction(formData: FormData) { await requirePagePermission("roles:manage"); const d = base.extend({ id: z.string().uuid() }).parse({ id: formData.get("id"), name: formData.get("name"), description: formData.get("description"), permissionIds: formData.getAll("permissionIds") }); await updateRole(d); redirect(`/admin/roles/${d.id}?message=saved`); }
export async function savePermissionMatrixAction(formData: FormData) { await requirePagePermission("roles:manage"); const roleId = z.string().uuid().parse(formData.get("roleId")); const permissionIds = z.array(z.string().uuid()).parse(formData.getAll("permissionIds")); await replaceRolePermissions(roleId, permissionIds); redirect("/admin/roles/permissions?message=saved"); }
