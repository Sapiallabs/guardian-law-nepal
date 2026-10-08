import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  datetime,
  index,
  int,
  json,
  mediumtext,
  mysqlTable,
  primaryKey,
  text,
  uniqueIndex,
  varchar,
  type AnyMySqlColumn,
} from "drizzle-orm/mysql-core";

const UUID_LENGTH = 36;

const uuid = (name: string) => varchar(name, { length: UUID_LENGTH });
const primaryUuid = (name = "id") =>
  uuid(name).$defaultFn(() => crypto.randomUUID()).primaryKey();
const currentTimestamp = sql`CURRENT_TIMESTAMP(3)`;
const dateTime = (name: string) => datetime(name, { mode: "date", fsp: 3 });
const createdAt = dateTime("created_at").default(currentTimestamp).notNull();
const updatedAt = dateTime("updated_at").default(currentTimestamp).notNull();

// The section-to-current-revision reference is intentionally resolved after
// both tables are defined, avoiding a TypeScript inference cycle while still
// emitting and retaining the InnoDB foreign key.
const currentPublishedRevisionTarget: { column?: AnyMySqlColumn } = {};

// Better Auth authentication tables. UUIDs are permanent identities; no email
// address or role label is used as a primary key.
export const users = mysqlTable(
  "users",
  {
    id: primaryUuid(),
    name: text("name").notNull(),
    email: varchar("email", { length: 255 }).notNull(),
    emailVerified: boolean("email_verified").default(false).notNull(),
    image: text("image"),
    createdAt,
    updatedAt,
  },
  (table) => [uniqueIndex("users_email_unique").on(table.email)],
);

export const sessions = mysqlTable(
  "sessions",
  {
    id: primaryUuid(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: varchar("token", { length: 255 }).notNull(),
    expiresAt: dateTime("expires_at").notNull(),
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    createdAt,
    updatedAt,
  },
  (table) => [
    uniqueIndex("sessions_token_unique").on(table.token),
    index("sessions_user_id_index").on(table.userId),
  ],
);

export const accounts = mysqlTable(
  "accounts",
  {
    id: primaryUuid(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    providerId: varchar("provider_id", { length: 255 }).notNull(),
    issuer: varchar("issuer", { length: 255 }).notNull(),
    accountId: varchar("account_id", { length: 255 }).notNull(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: dateTime("access_token_expires_at"),
    refreshTokenExpiresAt: dateTime("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    createdAt,
    updatedAt,
  },
  (table) => [
    uniqueIndex("accounts_issuer_account_id_unique").on(
      table.issuer,
      table.accountId,
    ),
    index("accounts_user_id_index").on(table.userId),
  ],
);

export const verifications = mysqlTable(
  "verifications",
  {
    id: primaryUuid(),
    identifier: varchar("identifier", { length: 255 }).notNull(),
    value: text("value").notNull(),
    expiresAt: dateTime("expires_at").notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [index("verifications_identifier_index").on(table.identifier)],
);

// Application authorization is intentionally separate from authentication and
// is the sole authority for Guardian Law Nepal roles and permissions.
export const roles = mysqlTable(
  "roles",
  {
    id: primaryUuid(),
    key: varchar("key", { length: 191 }).notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    systemRole: boolean("system_role").default(false).notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [uniqueIndex("roles_key_unique").on(table.key)],
);

export const permissions = mysqlTable(
  "permissions",
  {
    id: primaryUuid(),
    key: varchar("key", { length: 191 }).notNull(),
    name: text("name").notNull(),
    description: text("description").notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [uniqueIndex("permissions_key_unique").on(table.key)],
);

export const userRoles = mysqlTable(
  "user_roles",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "restrict" }),
    createdAt,
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.roleId] }),
    index("user_roles_role_id_index").on(table.roleId),
  ],
);

export const rolePermissions = mysqlTable(
  "role_permissions",
  {
    roleId: uuid("role_id")
      .notNull()
      .references(() => roles.id, { onDelete: "cascade" }),
    permissionId: uuid("permission_id")
      .notNull()
      .references(() => permissions.id, { onDelete: "cascade" }),
    createdAt,
  },
  (table) => [primaryKey({ columns: [table.roleId, table.permissionId] })],
);

export const legalFamilies = mysqlTable(
  "legal_families",
  {
    id: primaryUuid(),
    title: text("title").notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    description: text("description"),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt,
    updatedAt,
  },
  (table) => [uniqueIndex("legal_families_slug_unique").on(table.slug)],
);

// Milestones 3–4: structured administrative legal content. Text never lives
// on sections themselves; only revision records contain editable legal text.
export const laws = mysqlTable(
  "laws",
  {
    id: primaryUuid(),
    title: text("title").notNull(),
    shortTitle: text("short_title"),
    slug: varchar("slug", { length: 255 }).notNull(),
    description: text("description"),
    legalFamilyId: uuid("legal_family_id").references(() => legalFamilies.id, {
      onDelete: "restrict",
    }),
    instrumentType: varchar("instrument_type", { length: 32 })
      .default("ACT")
      .notNull(),
    instrumentYear: varchar("instrument_year", { length: 32 }),
    provisionLabel: varchar("provision_label", { length: 64 })
      .default("Section")
      .notNull(),
    status: varchar("status", { length: 32 }).default("DRAFT").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt,
    updatedAt,
  },
  (table) => [uniqueIndex("laws_slug_unique").on(table.slug)],
);

export const chapters = mysqlTable(
  "chapters",
  {
    id: primaryUuid(),
    lawId: uuid("law_id")
      .notNull()
      .references(() => laws.id, { onDelete: "restrict" }),
    chapterNumber: varchar("chapter_number", { length: 64 }),
    title: text("title"),
    sortOrder: int("sort_order").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt,
    updatedAt,
  },
  (table) => [index("chapters_law_order_index").on(table.lawId, table.sortOrder)],
);

export const sections = mysqlTable(
  "sections",
  {
    id: primaryUuid(),
    lawId: uuid("law_id")
      .notNull()
      .references(() => laws.id, { onDelete: "restrict" }),
    chapterId: uuid("chapter_id")
      .notNull()
      .references(() => chapters.id, { onDelete: "restrict" }),
    sectionNumber: varchar("section_number", { length: 64 }).notNull(),
    title: text("title").notNull(),
    sortOrder: int("sort_order").notNull(),
    status: varchar("status", { length: 32 }).default("DRAFT").notNull(),
    // A section is initially inserted with a null pointer, then updated after
    // its first revision is inserted in the same transaction.
    currentPublishedRevisionId: uuid("current_published_revision_id").references(
      () => {
        if (!currentPublishedRevisionTarget.column) {
          throw new Error("The section revision schema has not been initialized.");
        }
        return currentPublishedRevisionTarget.column;
      },
      { onDelete: "restrict" },
    ),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt,
    updatedAt,
  },
  (table) => [
    index("sections_chapter_order_index").on(table.chapterId, table.sortOrder),
    index("sections_law_index").on(table.lawId),
    index("sections_law_section_number_index").on(
      table.lawId,
      table.sectionNumber,
    ),
    index("sections_section_number_index").on(table.sectionNumber),
  ],
);

// Administrative content events are not legal revisions. These identifiers
// intentionally are snapshots rather than restrictive foreign keys: an audit
// event must remain available even if its law, chapter, section, or actor is
// later removed through a separately authorized administrative workflow.
//
// The physical table name is retained for backwards compatibility with the
// existing section-reorder audit trail. Non-reorder events leave the
// reorder-specific columns null and carry their immutable detail in metadata.
export const sectionReorderAuditEvents = mysqlTable(
  "section_reorder_audit_events",
  {
    id: primaryUuid(),
    action: varchar("action", { length: 64 }).notNull(),
    lawId: uuid("law_id").notNull(),
    chapterId: uuid("chapter_id").notNull(),
    sectionId: uuid("section_id"),
    sectionNumber: varchar("section_number", { length: 64 }),
    oldSortOrder: int("old_sort_order"),
    newSortOrder: int("new_sort_order"),
    placement: varchar("placement", { length: 16 }),
    targetSectionId: uuid("target_section_id"),
    targetSectionNumber: varchar("target_section_number", { length: 64 }),
    // This is an immutable snapshot of the authenticated server principal
    // that caused the reorder. It deliberately has no client-controlled
    // counterpart and remains after a later user deletion.
    changedByUserId: uuid("changed_by_user_id").notNull(),
    changedAt: dateTime("changed_at").default(currentTimestamp).notNull(),
    metadata: json("metadata").notNull(),
  },
  (table) => [
    index("section_reorder_audit_events_law_changed_index").on(
      table.lawId,
      table.changedAt,
    ),
    index("section_reorder_audit_events_section_changed_index").on(
      table.sectionId,
      table.changedAt,
    ),
    index("section_reorder_audit_events_changed_by_user_index").on(
      table.changedByUserId,
      table.changedAt,
    ),
  ],
);

export const amendments = mysqlTable(
  "amendments",
  {
    id: primaryUuid(),
    lawId: uuid("law_id")
      .notNull()
      .references(() => laws.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    shortDisplayTitle: text("short_display_title"),
    amendmentYear: varchar("amendment_year", { length: 32 }),
    reference: text("reference"),
    description: text("description"),
    particulars: text("particulars"),
    publicationDate: dateTime("publication_date"),
    gazettePublicationDate: dateTime("gazette_publication_date"),
    effectiveDate: dateTime("effective_date"),
    status: varchar("status", { length: 32 }).default("DRAFT").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    publishedBy: uuid("published_by").references(() => users.id, {
      onDelete: "restrict",
    }),
    publishedAt: dateTime("published_at"),
    createdAt,
    updatedAt,
  },
  (table) => [index("amendments_law_date_index").on(table.lawId, table.effectiveDate)],
);

export const sectionRevisions = mysqlTable(
  "section_revisions",
  {
    id: primaryUuid(),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "restrict" }),
    revisionNumber: int("revision_number").notNull(),
    status: varchar("status", { length: 32 }).default("DRAFT").notNull(),
    contentJson: json("content_json").notNull(),
    contentText: mediumtext("content_text").notNull(),
    changeNote: text("change_note"),
    // This is an immutable audit classification, not reader-facing free text.
    revisionReason: varchar("revision_reason", { length: 32 })
      .default("INITIAL")
      .notNull(),
    correctionNote: text("correction_note"),
    amendmentId: uuid("amendment_id").references(() => amendments.id, {
      onDelete: "restrict",
    }),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    publishedBy: uuid("published_by").references(() => users.id, {
      onDelete: "restrict",
    }),
    publishedAt: dateTime("published_at"),
    effectiveDate: dateTime("effective_date"),
    createdAt,
    updatedAt,
  },
  (table) => [
    uniqueIndex("section_revisions_section_revision_unique").on(
      table.sectionId,
      table.revisionNumber,
    ),
    index("section_revisions_section_status_index").on(
      table.sectionId,
      table.status,
    ),
    check(
      "section_revisions_reason_check",
      sql`${table.revisionReason} in ('INITIAL', 'LEGAL_CHANGE', 'CORRECTION', 'LEGACY_UNCLASSIFIED')`,
    ),
  ],
);

currentPublishedRevisionTarget.column = sectionRevisions.id;

// Private research records are deliberately separate from legal content. They
// retain the immutable published revision they were created against.
export const annotations = mysqlTable(
  "annotations",
  {
    id: primaryUuid(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "restrict" }),
    sectionRevisionId: uuid("section_revision_id")
      .notNull()
      .references(() => sectionRevisions.id, { onDelete: "restrict" }),
    selectedText: text("selected_text").notNull(),
    anchor: json("anchor").notNull(),
    noteContent: text("note_content"),
    createdAt,
    updatedAt,
  },
  (table) => [
    index("annotations_user_revision_index").on(
      table.userId,
      table.sectionRevisionId,
    ),
    index("annotations_section_index").on(table.sectionId),
  ],
);

export const annotationComments = mysqlTable(
  "annotation_comments",
  {
    id: primaryUuid(),
    annotationId: uuid("annotation_id")
      .notNull()
      .references(() => annotations.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    commentContent: text("comment_content").notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [
    index("annotation_comments_annotation_index").on(table.annotationId),
    index("annotation_comments_user_index").on(table.userId),
  ],
);

export const bookmarks = mysqlTable(
  "bookmarks",
  {
    id: primaryUuid(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "restrict" }),
    createdAt,
  },
  (table) => [
    uniqueIndex("bookmarks_user_section_unique").on(
      table.userId,
      table.sectionId,
    ),
    index("bookmarks_user_created_index").on(table.userId, table.createdAt),
  ],
);

export const recentViews = mysqlTable(
  "recent_views",
  {
    id: primaryUuid(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    sectionId: uuid("section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "restrict" }),
    sectionRevisionId: uuid("section_revision_id").references(
      () => sectionRevisions.id,
      { onDelete: "restrict" },
    ),
    viewedAt: dateTime("viewed_at").default(currentTimestamp).notNull(),
  },
  (table) => [
    uniqueIndex("recent_views_user_section_unique").on(
      table.userId,
      table.sectionId,
    ),
    index("recent_views_user_viewed_index").on(table.userId, table.viewedAt),
  ],
);

export const amendmentActions = mysqlTable(
  "amendment_actions",
  {
    id: primaryUuid(),
    amendmentId: uuid("amendment_id")
      .notNull()
      .references(() => amendments.id, { onDelete: "restrict" }),
    actionType: varchar("action_type", { length: 32 }).notNull(),
    sectionId: uuid("section_id").references(() => sections.id, {
      onDelete: "restrict",
    }),
    chapterId: uuid("chapter_id").references(() => chapters.id, {
      onDelete: "restrict",
    }),
    insertAfterSectionId: uuid("insert_after_section_id").references(
      () => sections.id,
      { onDelete: "restrict" },
    ),
    resultingRevisionId: uuid("resulting_revision_id").references(
      () => sectionRevisions.id,
      { onDelete: "restrict" },
    ),
    previousSectionNumber: varchar("previous_section_number", { length: 64 }),
    newSectionNumber: varchar("new_section_number", { length: 64 }),
    newSectionTitle: text("new_section_title"),
    description: text("description"),
    plannedContentJson: json("planned_content_json"),
    plannedContentText: mediumtext("planned_content_text"),
    citationPlacement: varchar("citation_placement", { length: 32 })
      .default("SECTION")
      .notNull(),
    citationAnchor: json("citation_anchor"),
    sortOrder: int("sort_order").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt,
  },
  (table) => [
    index("amendment_actions_amendment_order_index").on(
      table.amendmentId,
      table.sortOrder,
    ),
    index("amendment_actions_section_index").on(table.sectionId),
  ],
);

export const sectionLinks = mysqlTable(
  "section_links",
  {
    id: primaryUuid(),
    sourceSectionId: uuid("source_section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "restrict" }),
    targetSectionId: uuid("target_section_id")
      .notNull()
      .references(() => sections.id, { onDelete: "restrict" }),
    relationshipType: varchar("relationship_type", { length: 32 })
      .default("RELATED")
      .notNull(),
    linkText: text("link_text").notNull(),
    editorDescription: text("editor_description"),
    displayOrder: int("display_order").default(0).notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt,
    updatedAt,
  },
  (table) => [
    uniqueIndex("section_links_source_target_unique").on(
      table.sourceSectionId,
      table.targetSectionId,
    ),
    index("section_links_target_index").on(table.targetSectionId),
  ],
);

export const editorNotes = mysqlTable(
  "editor_notes",
  {
    id: primaryUuid(),
    lawId: uuid("law_id")
      .notNull()
      .references(() => laws.id, { onDelete: "restrict" }),
    sectionId: uuid("section_id").references(() => sections.id, {
      onDelete: "restrict",
    }),
    sectionRevisionId: uuid("section_revision_id").references(
      () => sectionRevisions.id,
      { onDelete: "restrict" },
    ),
    title: text("title"),
    contentJson: json("content_json").notNull(),
    contentText: mediumtext("content_text").notNull(),
    status: varchar("status", { length: 32 }).default("DRAFT").notNull(),
    displayOrder: int("display_order").default(0).notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    publishedBy: uuid("published_by").references(() => users.id, {
      onDelete: "restrict",
    }),
    publishedAt: dateTime("published_at"),
    createdAt,
    updatedAt,
  },
  (table) => [
    index("editor_notes_law_section_index").on(
      table.lawId,
      table.sectionId,
      table.status,
    ),
  ],
);
