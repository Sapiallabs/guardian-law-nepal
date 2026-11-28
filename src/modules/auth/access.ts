import "server-only";
import { eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDatabase } from "@/db/client";
import { permissions, rolePermissions, roles, userRoles } from "@/db/schema";
import { auth } from "./auth";
import { accessStatus, type PermissionKey, type RoleKey } from "./rbac";
import { hasSuperAdminRole } from "./user-deletion-policy";

export type Principal = {
  id: string;
  name: string;
  email: string;
  roles: RoleKey[];
  permissions: PermissionKey[];
};

export async function getCurrentPrincipal(): Promise<Principal | null> {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return null;

  const rows = await getDatabase()
    .select({ roleKey: roles.key, permissionKey: permissions.key })
    .from(userRoles)
    .innerJoin(roles, eq(userRoles.roleId, roles.id))
    .leftJoin(rolePermissions, eq(roles.id, rolePermissions.roleId))
    .leftJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
    .where(eq(userRoles.userId, session.user.id));

  return {
    id: session.user.id,
    name: session.user.name,
    email: session.user.email,
    roles: [...new Set(rows.map((row) => row.roleKey))] as RoleKey[],
    permissions: [
      ...new Set(
        rows.flatMap((row) => (row.permissionKey ? [row.permissionKey] : [])),
      ),
    ] as PermissionKey[],
  };
}

export async function getAccessResult(permission: PermissionKey): Promise<
  | { kind: "unauthenticated" }
  | { kind: "forbidden"; principal: Principal }
  | { kind: "authorized"; principal: Principal }
> {
  const principal = await getCurrentPrincipal();
  if (!principal) return { kind: "unauthenticated" };
  const status = accessStatus(principal, permission);
  if (status === "forbidden") {
    return { kind: "forbidden", principal };
  }
  return { kind: "authorized", principal };
}

/** Authentication-only guard for Community participation.  Community members
 * do not need a legal drafting permission in order to ask or answer. */
export async function requireAuthenticatedUser() {
  const principal = await getCurrentPrincipal();
  if (!principal) redirect("/login");
  return principal;
}

export async function requirePagePermission(permission: PermissionKey) {
  const result = await getAccessResult(permission);
  if (result.kind === "unauthenticated") redirect("/login");
  if (result.kind === "forbidden") redirect("/unauthorized");
  return result.principal;
}

/**
 * User deletion is intentionally stricter than the user-management page.
 * The role is read from the current database-backed principal, never trusted
 * from the client or inferred from a rendered control.
 */
export async function requireSuperAdmin() {
  const principal = await requirePagePermission("users:manage");
  if (!hasSuperAdminRole(principal.roles)) redirect("/unauthorized");
  return principal;
}
