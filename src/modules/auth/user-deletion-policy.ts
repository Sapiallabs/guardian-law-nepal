import { ROLE_KEYS } from "./rbac";

export const USER_DELETION_ERROR_CODES = {
  notSuperAdmin: "not-super-admin",
  selfDelete: "self-delete",
  lastSuperAdmin: "last-super-admin",
  hasDependentRecords: "user-has-records",
  notFound: "user-not-found",
} as const;

export type UserDeletionErrorCode =
  (typeof USER_DELETION_ERROR_CODES)[keyof typeof USER_DELETION_ERROR_CODES];

export class UserDeletionError extends Error {
  readonly code: UserDeletionErrorCode;

  constructor(code: UserDeletionErrorCode) {
    super(code);
    this.name = "UserDeletionError";
    this.code = code;
  }
}

export function hasSuperAdminRole(roles: readonly string[]) {
  return roles.includes(ROLE_KEYS.superAdmin);
}

export function getUserDeletionErrorCode(input: {
  actorId: string;
  actorRoles: readonly string[];
  targetId: string;
  targetIsSuperAdmin: boolean;
  superAdminCount: number;
  hasDependentRecords: boolean;
}): UserDeletionErrorCode | null {
  if (!hasSuperAdminRole(input.actorRoles)) {
    return USER_DELETION_ERROR_CODES.notSuperAdmin;
  }

  if (input.actorId === input.targetId) {
    return USER_DELETION_ERROR_CODES.selfDelete;
  }

  if (input.targetIsSuperAdmin && input.superAdminCount <= 1) {
    return USER_DELETION_ERROR_CODES.lastSuperAdmin;
  }

  if (input.hasDependentRecords) {
    return USER_DELETION_ERROR_CODES.hasDependentRecords;
  }

  return null;
}
