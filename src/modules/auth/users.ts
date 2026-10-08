import "server-only";
import { eq, or, sql } from "drizzle-orm";
import { getDatabase } from "@/db/client";
import {
  amendmentActions,
  amendments,
  annotationComments,
  annotations,
  bookmarks,
  chapters,
  editorNotes,
  legalFamilies,
  laws,
  recentViews,
  roles,
  sectionLinks,
  sectionRevisions,
  sections,
  userRoles,
  users,
} from "@/db/schema";
import { provisioningAuth } from "./auth";
import { assignSingleRole } from "./seed";
import { ROLE_KEYS } from "./rbac";
import {
  getUserDeletionErrorCode,
  hasSuperAdminRole,
  UserDeletionError,
} from "./user-deletion-policy";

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
  const db = getDatabase();
  await db.transaction(async (tx) => {
    const [nextRole] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.key, role))
      .limit(1);
    if (!nextRole) throw new Error("Selected role does not exist.");

    const [superAdminRole] = await tx
      .select({ id: roles.id })
      .from(roles)
      .where(eq(roles.key, ROLE_KEYS.superAdmin))
      .limit(1);
    if (!superAdminRole) {
      throw new Error("Super Admin role is missing. Run the seed command first.");
    }

    // This is the same lock used by user deletion, so concurrent demotions and
    // deletions cannot both decide that another Super Admin will remain.
    await tx.execute(
      sql`select user_id from user_roles where role_id = ${superAdminRole.id} for update`,
    );

    const currentRoles = await tx
      .select({ roleId: userRoles.roleId })
      .from(userRoles)
      .where(eq(userRoles.userId, userId));
    const isSuperAdmin = currentRoles.some(
      (currentRole) => currentRole.roleId === superAdminRole.id,
    );

    if (isSuperAdmin && nextRole.id !== superAdminRole.id) {
      const superAdmins = await tx
        .select({ userId: userRoles.userId })
        .from(userRoles)
        .where(eq(userRoles.roleId, superAdminRole.id));
      if (superAdmins.length <= 1) {
        throw new Error("At least one Super Admin must remain assigned.");
      }
    }

    await tx.delete(userRoles).where(eq(userRoles.userId, userId));
    await tx.insert(userRoles).values({ userId, roleId: nextRole.id });
  });
}

function isForeignKeyConstraintError(error: unknown) {
  if (!error || typeof error !== "object") return false;
  const databaseError = error as { code?: unknown; errno?: unknown };
  return databaseError.code === "ER_ROW_IS_REFERENCED" ||
    databaseError.code === "ER_ROW_IS_REFERENCED_2" ||
    databaseError.errno === 1451;
}

/**
 * Permanently removes only a fresh, dependency-free account. Existing cascade
 * rules clean up authentication state (sessions, accounts, and role mappings),
 * while every legal-history and private-research relationship remains intact.
 */
export async function deleteManagedUser(input: {
  userId: string;
  actor: { id: string; roles: readonly string[] };
}) {
  if (!hasSuperAdminRole(input.actor.roles)) {
    throw new UserDeletionError("not-super-admin");
  }

  if (input.actor.id === input.userId) {
    throw new UserDeletionError("self-delete");
  }

  try {
    await getDatabase().transaction(async (tx) => {
      await tx.execute(sql`select id from users where id = ${input.userId} for update`);

      const [target] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, input.userId))
        .limit(1);

      if (!target) throw new UserDeletionError("user-not-found");

      const targetRoles = await tx
        .select({ key: roles.key })
        .from(userRoles)
        .innerJoin(roles, eq(userRoles.roleId, roles.id))
        .where(eq(userRoles.userId, input.userId));
      const targetIsSuperAdmin = targetRoles.some(
        (role) => role.key === ROLE_KEYS.superAdmin,
      );

      let superAdminCount = 0;
      if (targetIsSuperAdmin) {
        const [superAdminRole] = await tx
          .select({ id: roles.id })
          .from(roles)
          .where(eq(roles.key, ROLE_KEYS.superAdmin))
          .limit(1);
        if (!superAdminRole) {
          throw new Error("The Super Admin role is missing.");
        }

        // Serialize removal of Super Admin assignments in this deletion flow.
        await tx.execute(
          sql`select user_id from user_roles where role_id = ${superAdminRole.id} for update`,
        );
        const superAdmins = await tx
          .select({ userId: userRoles.userId })
          .from(userRoles)
          .where(eq(userRoles.roleId, superAdminRole.id));
        superAdminCount = superAdmins.length;
      }

      // These are all non-authentication user foreign keys. Do not delete or
      // reassign any legal, audit, or private research record just to remove a
      // user account. The database's RESTRICT constraints remain a final guard.
      const dependencyChecks = await Promise.all([
        tx.select({ id: legalFamilies.id }).from(legalFamilies).where(or(eq(legalFamilies.createdBy, input.userId), eq(legalFamilies.updatedBy, input.userId))).limit(1),
        tx.select({ id: laws.id }).from(laws).where(or(eq(laws.createdBy, input.userId), eq(laws.updatedBy, input.userId))).limit(1),
        tx.select({ id: chapters.id }).from(chapters).where(or(eq(chapters.createdBy, input.userId), eq(chapters.updatedBy, input.userId))).limit(1),
        tx.select({ id: sections.id }).from(sections).where(or(eq(sections.createdBy, input.userId), eq(sections.updatedBy, input.userId))).limit(1),
        tx.select({ id: amendments.id }).from(amendments).where(or(eq(amendments.createdBy, input.userId), eq(amendments.updatedBy, input.userId), eq(amendments.publishedBy, input.userId))).limit(1),
        tx.select({ id: sectionRevisions.id }).from(sectionRevisions).where(or(eq(sectionRevisions.createdBy, input.userId), eq(sectionRevisions.updatedBy, input.userId), eq(sectionRevisions.publishedBy, input.userId))).limit(1),
        tx.select({ id: annotations.id }).from(annotations).where(eq(annotations.userId, input.userId)).limit(1),
        tx.select({ id: annotationComments.id }).from(annotationComments).where(eq(annotationComments.userId, input.userId)).limit(1),
        tx.select({ id: bookmarks.id }).from(bookmarks).where(eq(bookmarks.userId, input.userId)).limit(1),
        tx.select({ id: recentViews.id }).from(recentViews).where(eq(recentViews.userId, input.userId)).limit(1),
        tx.select({ id: amendmentActions.id }).from(amendmentActions).where(eq(amendmentActions.createdBy, input.userId)).limit(1),
        tx.select({ id: sectionLinks.id }).from(sectionLinks).where(eq(sectionLinks.createdBy, input.userId)).limit(1),
        tx.select({ id: editorNotes.id }).from(editorNotes).where(or(eq(editorNotes.createdBy, input.userId), eq(editorNotes.updatedBy, input.userId), eq(editorNotes.publishedBy, input.userId))).limit(1),
      ]);
      const hasDependentRecords = dependencyChecks.some(
        (records) => records.length > 0,
      );

      const errorCode = getUserDeletionErrorCode({
        actorId: input.actor.id,
        actorRoles: input.actor.roles,
        targetId: target.id,
        targetIsSuperAdmin,
        superAdminCount,
        hasDependentRecords,
      });
      if (errorCode) throw new UserDeletionError(errorCode);

      await tx.delete(users).where(eq(users.id, input.userId));
    });
  } catch (error) {
    if (error instanceof UserDeletionError) throw error;
    if (isForeignKeyConstraintError(error)) {
      throw new UserDeletionError("user-has-records");
    }
    throw error;
  }
}

export const assignableRoles = [
  { key: ROLE_KEYS.superAdmin, name: "Super Admin" },
  { key: ROLE_KEYS.contentEditor, name: "Content Editor" },
  { key: ROLE_KEYS.generalUser, name: "General User" },
] as const;

export async function listAssignableRoles() { return getDatabase().select({ key: roles.key, name: roles.name }).from(roles).orderBy(roles.name); }
