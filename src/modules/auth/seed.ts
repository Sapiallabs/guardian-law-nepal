import { eq, sql } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import { communityCategories, permissions, rolePermissions, roles, userRoles, users } from "@/db/schema";
import { provisioningAuth } from "./auth";
import { ROLE_KEYS, permissionDefinitions, roleDefinitions, rolePermissionKeys } from "./rbac";

export async function seedRolesAndPermissions() {
  const db = getDatabase();
  await db.insert(roles).values([...roleDefinitions]).onDuplicateKeyUpdate({ set: { id: sql`id` } });
  await db.update(roles).set({ systemRole: true }).where(sql`${roles.key} in (${ROLE_KEYS.superAdmin}, ${ROLE_KEYS.contentEditor}, ${ROLE_KEYS.generalUser})`);
  await db.insert(permissions).values([...permissionDefinitions]).onDuplicateKeyUpdate({ set: { id: sql`id` } });

  const roleRows = await db.select().from(roles);
  const permissionRows = await db.select().from(permissions);
  const rolesByKey = new Map(roleRows.map((role) => [role.key, role]));
  const permissionsByKey = new Map(permissionRows.map((permission) => [permission.key, permission]));

  const mappings = Object.entries(rolePermissionKeys).flatMap(([roleKey, keys]) => {
    const role = rolesByKey.get(roleKey);
    if (!role) return [];
    return keys.flatMap((permissionKey) => {
      const permission = permissionsByKey.get(permissionKey);
      return permission ? [{ roleId: role.id, permissionId: permission.id }] : [];
    });
  });
  if (mappings.length) await db.insert(rolePermissions).values(mappings).onDuplicateKeyUpdate({ set: { roleId: sql`role_id` } });
  await db.insert(communityCategories).values([
    { name: "Company Law", slug: "company-law", description: "Companies, directors, governance, and corporate compliance.", sortOrder: 10 },
    { name: "Tax", slug: "tax", description: "Income tax, VAT, customs, and tax procedure.", sortOrder: 20 },
    { name: "Banking & Finance", slug: "banking-finance", description: "Banking, NRB directions, lending, and financial compliance.", sortOrder: 30 },
    { name: "Audit & Accounting", slug: "audit-accounting", description: "Audit practice, accounting standards, and professional reporting.", sortOrder: 40 },
    { name: "Employment & Labour", slug: "employment-labour", description: "Employment, labour, and workplace compliance.", sortOrder: 50 },
    { name: "General Practice", slug: "general-practice", description: "Other practical Nepalese legal questions.", sortOrder: 90 },
  ]).onDuplicateKeyUpdate({ set: { slug: sql`slug` } });
}

export async function assignSingleRole(userId: string, roleKey: string) {
  const db = getDatabase();
  const [role] = await db.select().from(roles).where(eq(roles.key, roleKey)).limit(1);
  if (!role) throw new Error("Selected role does not exist.");
  await db.transaction(async (tx) => {
    await tx.delete(userRoles).where(eq(userRoles.userId, userId));
    await tx.insert(userRoles).values({ userId, roleId: role.id });
  });
}

export async function provisionInitialSuperAdmin() {
  const email = process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
  const name = process.env.BOOTSTRAP_SUPER_ADMIN_NAME?.trim() || "Guardian Learning Hub Administrator";
  if (!email && !password) return false;
  if (!email || !password) throw new Error("Set both BOOTSTRAP_SUPER_ADMIN_EMAIL and BOOTSTRAP_SUPER_ADMIN_PASSWORD.");

  const db = getDatabase();
  let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  if (!user) {
    await provisioningAuth.api.signUpEmail({ body: { name, email, password } });
    [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  }
  if (!user) throw new Error("Could not create the bootstrap Super Admin.");
  await assignSingleRole(user.id, ROLE_KEYS.superAdmin);
  return true;
}

export async function ensureLastSuperAdminIsRetained(userId: string, nextRoleKey: string) {
  if (nextRoleKey === ROLE_KEYS.superAdmin) return;
  const db = getDatabase();
  const [superAdminRole] = await db.select().from(roles).where(eq(roles.key, ROLE_KEYS.superAdmin)).limit(1);
  if (!superAdminRole) throw new Error("Super Admin role is missing. Run the seed command first.");
  const current = await db.select().from(userRoles).where(eq(userRoles.userId, userId));
  const isSuperAdmin = current.some((item) => item.roleId === superAdminRole.id);
  if (!isSuperAdmin) return;
  const administrators = await db.select().from(userRoles).where(eq(userRoles.roleId, superAdminRole.id));
  if (administrators.length <= 1) throw new Error("At least one Super Admin must remain assigned.");
}
