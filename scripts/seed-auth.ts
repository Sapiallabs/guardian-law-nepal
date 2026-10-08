import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { betterAuth } from "better-auth/minimal";
import { config } from "dotenv";
import { eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import mysql from "mysql2/promise";
import { getServerEnvironment } from "@/lib/env.server";
import * as schema from "@/db/schema";
import { permissions, rolePermissions, roles, userRoles, users } from "@/db/schema";
import { ROLE_KEYS, permissionDefinitions, roleDefinitions, rolePermissionKeys } from "@/modules/auth/rbac";

config({ path: ".env.local", override: false });

async function main() {
  const environment = getServerEnvironment();
  if (!environment.AUTH_SECRET) throw new Error("AUTH_SECRET is required to seed authentication data.");

  const client = await mysql.createConnection(environment.DATABASE_URL);
  const db = drizzle({ client, schema, mode: "default" });
  const provisioningAuth = betterAuth({
    appName: "Guardian Learning Hub",
    baseURL: environment.APP_URL,
    secret: environment.AUTH_SECRET,
    database: drizzleAdapter(db, { provider: "mysql", schema }),
    advanced: { database: { generateId: "uuid" } },
    user: { modelName: "users" },
    session: { modelName: "sessions" },
    account: { modelName: "accounts" },
    verification: { modelName: "verifications" },
    emailAndPassword: { enabled: true, autoSignIn: false },
  });

  try {
    await db.insert(roles).values([...roleDefinitions]).onDuplicateKeyUpdate({ set: { key: sql`${roles.key}` } });
    await db.insert(permissions).values([...permissionDefinitions]).onDuplicateKeyUpdate({ set: { key: sql`${permissions.key}` } });
    const roleRows = await db.select().from(roles);
    const permissionRows = await db.select().from(permissions);
    const rolesByKey = new Map(roleRows.map((role) => [role.key, role]));
    const permissionsByKey = new Map(permissionRows.map((permission) => [permission.key, permission]));
    const mappings = Object.entries(rolePermissionKeys).flatMap(([roleKey, keys]) => {
      const role = rolesByKey.get(roleKey);
      return role ? keys.flatMap((permissionKey) => {
        const permission = permissionsByKey.get(permissionKey);
        return permission ? [{ roleId: role.id, permissionId: permission.id }] : [];
      }) : [];
    });
    if (mappings.length) {
      await db.insert(rolePermissions).values(mappings).onDuplicateKeyUpdate({
        set: { roleId: sql`${rolePermissions.roleId}` },
      });
    }

    const email = process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;
    const name = process.env.BOOTSTRAP_SUPER_ADMIN_NAME?.trim() || "Guardian Learning Hub Administrator";
    let created = false;
    if (email || password) {
      if (!email || !password) throw new Error("Set both BOOTSTRAP_SUPER_ADMIN_EMAIL and BOOTSTRAP_SUPER_ADMIN_PASSWORD.");
      let [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (!user) {
        await provisioningAuth.api.signUpEmail({ body: { name, email, password } });
        [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
        created = true;
      }
      const superAdminRole = rolesByKey.get(ROLE_KEYS.superAdmin);
      if (!user || !superAdminRole) throw new Error("Could not ensure the bootstrap Super Admin.");
      await db.delete(userRoles).where(eq(userRoles.userId, user.id));
      await db.insert(userRoles).values({ userId: user.id, roleId: superAdminRole.id }).onDuplicateKeyUpdate({
        set: { userId: sql`${userRoles.userId}` },
      });
    }
    console.log(created ? "RBAC seeded and bootstrap Super Admin ensured." : "RBAC seeded. No bootstrap Super Admin environment values were supplied.");
  } finally {
    await client.end();
  }
}

void main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
