import "server-only";
import { eq } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { roles, userRoles, users } from "@/db/schema";
import { provisioningAuth } from "./auth";
import { assignSingleRole, ensureLastSuperAdminIsRetained } from "./seed";
import { ROLE_KEYS } from "./rbac";

export type ManagedUser = {
  id: string;
  name: string;
  email: string;
  role: string | null;
  createdAt: Date;
};

export async function listManagedUsers(): Promise<ManagedUser[]> {
  const rows = await getDatabase()
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: roles.key,
      createdAt: users.createdAt,
    })
    .from(users)
    .leftJoin(userRoles, eq(users.id, userRoles.userId))
    .leftJoin(roles, eq(userRoles.roleId, roles.id))
    .orderBy(users.createdAt);

  return rows;
}

export async function createManagedUser(input: {
  name: string;
  email: string;
  password: string;
  role: string;
}) {
  const response = await provisioningAuth.api.signUpEmail({ body: input });
  if (!response.user) throw new Error("Could not create the user.");
  await assignSingleRole(response.user.id, input.role);
}

export async function changeManagedUserRole(userId: string, role: string) {
  await ensureLastSuperAdminIsRetained(userId, role);
  await assignSingleRole(userId, role);
}

export const assignableRoles = [
  { key: ROLE_KEYS.superAdmin, name: "Super Admin" },
  { key: ROLE_KEYS.contentEditor, name: "Content Editor" },
  { key: ROLE_KEYS.generalUser, name: "General User" },
] as const;

export async function listAssignableRoles() { return getDatabase().select({ key: roles.key, name: roles.name }).from(roles).orderBy(roles.name); }
