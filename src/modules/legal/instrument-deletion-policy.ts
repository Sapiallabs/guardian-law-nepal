import { hasPermission, ROLE_KEYS } from "@/modules/auth/rbac";

import {
  hasPublishedInstrumentHistory,
  type DraftDeletionPolicyInput,
} from "./draft-deletion-policy";

export const INSTRUMENT_DELETION_ERROR_CODES = {
  notAuthorized: "not-authorized",
  publishedDeleteRequiresSuperAdmin: "published-delete-requires-super-admin",
  publishedConfirmationRequired: "published-confirmation-required",
  hasPrivateResearchRecords: "has-private-research-records",
  hasUnsafeDependencies: "has-unsafe-dependencies",
  notFound: "instrument-not-found",
} as const;

export type InstrumentDeletionErrorCode =
  (typeof INSTRUMENT_DELETION_ERROR_CODES)[keyof typeof INSTRUMENT_DELETION_ERROR_CODES];

export class InstrumentDeletionError extends Error {
  readonly code: InstrumentDeletionErrorCode;

  constructor(code: InstrumentDeletionErrorCode) {
    super(code);
    this.name = "InstrumentDeletionError";
    this.code = code;
  }
}

export type InstrumentDeletionActor = {
  roles: readonly string[];
  permissions: readonly string[];
};

/**
 * This is deliberately shared by the server action and deletion service. A
 * rendered button is not an authorization boundary: a forged action request
 * must be rejected using the freshly loaded instrument state and principal.
 */
export function getInstrumentDeletionAuthorizationError(
  input: DraftDeletionPolicyInput & {
    actor: InstrumentDeletionActor;
    publishedDeletionConfirmation?: string | null;
  },
): InstrumentDeletionErrorCode | null {
  if (!hasPermission(input.actor.permissions, "laws:manage")) {
    return INSTRUMENT_DELETION_ERROR_CODES.notAuthorized;
  }

  if (!hasPublishedInstrumentHistory(input)) {
    return null;
  }

  if (!input.actor.roles.includes(ROLE_KEYS.superAdmin)) {
    return INSTRUMENT_DELETION_ERROR_CODES.publishedDeleteRequiresSuperAdmin;
  }

  if (input.publishedDeletionConfirmation !== "DELETE") {
    return INSTRUMENT_DELETION_ERROR_CODES.publishedConfirmationRequired;
  }

  return null;
}
