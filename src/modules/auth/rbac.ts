export const ROLE_KEYS = {
  superAdmin: "super-admin",
  contentEditor: "content-editor",
  generalUser: "general-user",
} as const;

export const PERMISSION_KEYS = {
  manageUsers: "users:manage",
  manageRoles: "roles:manage",
  manageContent: "content:manage",
  readPublishedLaw: "law:read-published",
  manageLaws: "laws:manage",
  publishLaws: "laws:publish",
  manageAmendments: "amendments:manage",
  manageSectionLinks: "section-links:manage",
  manageEditorNotes: "editor-notes:manage",
  manageCommunityProfiles: "community:manage-profiles",
  manageCommunityReferences: "community:manage-reference-documents",
  moderateCommunity: "community:moderate",
} as const;

export type RoleKey = (typeof ROLE_KEYS)[keyof typeof ROLE_KEYS];
export type PermissionKey =
  (typeof PERMISSION_KEYS)[keyof typeof PERMISSION_KEYS];

export const roleDefinitions = [
  {
    key: ROLE_KEYS.superAdmin,
    name: "Super Admin",
    description: "Manages users and has all current application permissions.",
  },
  {
    key: ROLE_KEYS.contentEditor,
    name: "Content Editor",
    description: "Pre-authorized for future legal-content administration.",
  },
  {
    key: ROLE_KEYS.generalUser,
    name: "General User",
    description: "Reads published law when the reader milestone is available.",
  },
] as const;

export const permissionDefinitions = [
  { key: PERMISSION_KEYS.manageRoles, name: "Manage roles and permissions", description: "Create custom roles and assign the application permission catalogue." },
  { key: PERMISSION_KEYS.manageAmendments, name: "Manage amendments", description: "Create and manage amendment records and actions." },
  { key: PERMISSION_KEYS.manageSectionLinks, name: "Manage section links", description: "Create and remove related-section links." },
  { key: PERMISSION_KEYS.manageEditorNotes, name: "Manage Editor's Notes", description: "Create, edit, publish, and remove public editorial notes." },
  { key: PERMISSION_KEYS.manageCommunityProfiles, name: "Manage Community profiles", description: "Verify professional profiles and manage expertise badges." },
  { key: PERMISSION_KEYS.manageCommunityReferences, name: "Manage Reference Documents", description: "Register, update, and publish official Community reference documents." },
  { key: PERMISSION_KEYS.moderateCommunity, name: "Moderate Community", description: "Review reports and hide or restore Community content." },
  { key: PERMISSION_KEYS.publishLaws, name: "Publish legal revisions", description: "Publish a draft revision and set the current legal-text pointer." },
  { key: PERMISSION_KEYS.manageLaws, name: "Manage legal drafts", description: "Create and edit Acts, chapters, sections, and draft revisions." },
  {
    key: PERMISSION_KEYS.manageUsers,
    name: "Manage users",
    description: "Create users and change their assigned roles.",
  },
  {
    key: PERMISSION_KEYS.manageContent,
    name: "Manage legal content",
    description: "Reserved for later legal-content milestones.",
  },
  {
    key: PERMISSION_KEYS.readPublishedLaw,
    name: "Read published law",
    description: "Reserved for the future reader milestone.",
  },
] as const;

export const rolePermissionKeys: Record<RoleKey, PermissionKey[]> = {
  [ROLE_KEYS.superAdmin]: Object.values(PERMISSION_KEYS),
  [ROLE_KEYS.contentEditor]: [
    PERMISSION_KEYS.manageContent,
    PERMISSION_KEYS.readPublishedLaw,
    PERMISSION_KEYS.manageLaws,
    PERMISSION_KEYS.publishLaws,
    PERMISSION_KEYS.manageAmendments,
    PERMISSION_KEYS.manageSectionLinks,
    PERMISSION_KEYS.manageEditorNotes,
  ],
  [ROLE_KEYS.generalUser]: [PERMISSION_KEYS.readPublishedLaw],
};

export function hasPermission(
  permissions: readonly string[],
  permission: PermissionKey,
): boolean {
  return permissions.includes(permission);
}

export function accessStatus(
  principal: { permissions: readonly string[] } | null,
  permission: PermissionKey,
): "unauthenticated" | "forbidden" | "authorized" {
  if (!principal) return "unauthenticated";
  return hasPermission(principal.permissions, permission) ? "authorized" : "forbidden";
}
