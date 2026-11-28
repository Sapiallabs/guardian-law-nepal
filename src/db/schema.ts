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

// Community records are intentionally separate from the authoritative legal
// library.  They can cite a provision by its permanent ID, but never own or
// alter the provision text itself.
export const communityCategories = mysqlTable(
  "community_categories",
  {
    id: primaryUuid(),
    name: varchar("name", { length: 120 }).notNull(),
    slug: varchar("slug", { length: 160 }).notNull(),
    description: text("description"),
    sortOrder: int("sort_order").default(0).notNull(),
    isActive: boolean("is_active").default(true).notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [
    uniqueIndex("community_categories_slug_unique").on(table.slug),
    index("community_categories_active_order_index").on(
      table.isActive,
      table.sortOrder,
    ),
  ],
);

export const communityTags = mysqlTable(
  "community_tags",
  {
    id: primaryUuid(),
    name: varchar("name", { length: 80 }).notNull(),
    slug: varchar("slug", { length: 100 }).notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [uniqueIndex("community_tags_slug_unique").on(table.slug)],
);

export const communityQuestions = mysqlTable(
  "community_questions",
  {
    id: primaryUuid(),
    slug: varchar("slug", { length: 255 }).notNull(),
    title: text("title").notNull(),
    bodyJson: json("body_json").notNull(),
    bodyText: mediumtext("body_text").notNull(),
    // New questions can be posted without pre-classifying them. Historical
    // questions retain their category relation when one was supplied.
    categoryId: uuid("category_id").references(() => communityCategories.id, {
      onDelete: "restrict",
    }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: varchar("status", { length: 24 }).default("PUBLISHED").notNull(),
    answerCount: int("answer_count").default(0).notNull(),
    viewCount: int("view_count").default(0).notNull(),
    lastActivityAt: dateTime("last_activity_at").default(currentTimestamp).notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [
    uniqueIndex("community_questions_slug_unique").on(table.slug),
    index("community_questions_category_status_activity_index").on(
      table.categoryId,
      table.status,
      table.lastActivityAt,
    ),
    index("community_questions_author_created_index").on(
      table.authorId,
      table.createdAt,
    ),
    index("community_questions_status_answers_index").on(
      table.status,
      table.answerCount,
    ),
  ],
);

export const communityQuestionTags = mysqlTable(
  "community_question_tags",
  {
    questionId: uuid("question_id")
      .notNull()
      .references(() => communityQuestions.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => communityTags.id, { onDelete: "cascade" }),
    createdAt,
  },
  (table) => [
    primaryKey({ columns: [table.questionId, table.tagId] }),
    index("community_question_tags_tag_index").on(table.tagId),
  ],
);

export const communityAnswers = mysqlTable(
  "community_answers",
  {
    id: primaryUuid(),
    questionId: uuid("question_id")
      .notNull()
      .references(() => communityQuestions.id, { onDelete: "restrict" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    bodyJson: json("body_json").notNull(),
    bodyText: mediumtext("body_text").notNull(),
    status: varchar("status", { length: 24 }).default("PUBLISHED").notNull(),
    helpfulCount: int("helpful_count").default(0).notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [
    index("community_answers_question_status_created_index").on(
      table.questionId,
      table.status,
      table.createdAt,
    ),
    index("community_answers_author_created_index").on(table.authorId, table.createdAt),
  ],
);

// Replies are intentionally limited to one relation: every reply belongs to
// an answer, never another reply.  replyToUserId supplies conversational
// context without creating an unbounded comment tree.
export const communityReplies = mysqlTable(
  "community_replies",
  {
    id: primaryUuid(),
    answerId: uuid("answer_id")
      .notNull()
      .references(() => communityAnswers.id, { onDelete: "restrict" }),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    replyToUserId: uuid("reply_to_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    bodyJson: json("body_json").notNull(),
    bodyText: mediumtext("body_text").notNull(),
    status: varchar("status", { length: 24 }).default("PUBLISHED").notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [
    index("community_replies_answer_status_created_index").on(
      table.answerId,
      table.status,
      table.createdAt,
    ),
    index("community_replies_author_created_index").on(table.authorId, table.createdAt),
  ],
);

export const communityAnswerHelpfulVotes = mysqlTable(
  "community_answer_helpful_votes",
  {
    answerId: uuid("answer_id")
      .notNull()
      .references(() => communityAnswers.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    value: int("value").default(1).notNull(),
    createdAt,
  },
  (table) => [
    primaryKey({ columns: [table.answerId, table.userId] }),
    index("community_helpful_votes_user_index").on(table.userId, table.createdAt),
  ],
);

export const communityQuestionFollows = mysqlTable(
  "community_question_follows",
  {
    questionId: uuid("question_id")
      .notNull()
      .references(() => communityQuestions.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    createdAt,
  },
  (table) => [
    primaryKey({ columns: [table.questionId, table.userId] }),
    index("community_follows_user_created_index").on(table.userId, table.createdAt),
  ],
);

export const communityQuestionLikes = mysqlTable(
  "community_question_likes",
  {
    questionId: uuid("question_id").notNull().references(() => communityQuestions.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    createdAt,
  },
  (table) => [
    primaryKey({ columns: [table.questionId, table.userId] }),
    index("community_question_likes_user_index").on(table.userId, table.createdAt),
  ],
);

export const communityReplyVotes = mysqlTable(
  "community_reply_votes",
  {
    replyId: uuid("reply_id").notNull().references(() => communityReplies.id, { onDelete: "cascade" }),
    userId: uuid("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
    value: int("value").notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [
    primaryKey({ columns: [table.replyId, table.userId] }),
    index("community_reply_votes_user_index").on(table.userId, table.createdAt),
  ],
);

export const communityQuestionViews = mysqlTable(
  "community_question_views",
  {
    questionId: uuid("question_id").notNull().references(() => communityQuestions.id, { onDelete: "cascade" }),
    viewerKey: varchar("viewer_key", { length: 128 }).notNull(),
    lastViewedAt: dateTime("last_viewed_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.questionId, table.viewerKey] }),
    index("community_question_views_viewed_index").on(table.lastViewedAt),
  ],
);

export const communityComments = mysqlTable(
  "community_comments",
  {
    id: primaryUuid(),
    questionId: uuid("question_id").references(() => communityQuestions.id, { onDelete: "cascade" }),
    answerId: uuid("answer_id").references(() => communityAnswers.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").notNull().references(() => users.id, { onDelete: "restrict" }),
    bodyText: text("body_text").notNull(),
    status: varchar("status", { length: 24 }).default("PUBLISHED").notNull(),
    createdAt,
    updatedAt,
  },
  (table) => [
    index("community_comments_question_created_index").on(table.questionId, table.status, table.createdAt),
    index("community_comments_answer_created_index").on(table.answerId, table.status, table.createdAt),
    index("community_comments_author_created_index").on(table.authorId, table.createdAt),
  ],
);

export const referenceDocuments = mysqlTable(
  "reference_documents",
  {
    id: primaryUuid(),
    title: text("title").notNull(),
    slug: varchar("slug", { length: 255 }).notNull(),
    documentType: varchar("document_type", { length: 64 }).notNull(),
    issuingAuthority: varchar("issuing_authority", { length: 255 }).notNull(),
    referenceNumber: varchar("reference_number", { length: 160 }),
    issueDate: dateTime("issue_date"),
    effectiveDate: dateTime("effective_date"),
    legalFamilyId: uuid("legal_family_id").references(() => legalFamilies.id, {
      onDelete: "restrict",
    }),
    relatedLawId: uuid("related_law_id").references(() => laws.id, {
      onDelete: "restrict",
    }),
    description: text("description"),
    officialUrl: text("official_url"),
    controlledPdfPath: text("controlled_pdf_path"),
    status: varchar("status", { length: 24 }).default("DRAFT").notNull(),
    createdBy: uuid("created_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    updatedBy: uuid("updated_by")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    publishedAt: dateTime("published_at"),
    createdAt,
    updatedAt,
  },
  (table) => [
    uniqueIndex("reference_documents_slug_unique").on(table.slug),
    index("reference_documents_status_type_date_index").on(
      table.status,
      table.documentType,
      table.issueDate,
    ),
    index("reference_documents_related_law_index").on(table.relatedLawId),
  ],
);

// Citation snapshots deliberately do not foreign-key legal section/revision
// IDs.  A super-admin may permanently remove a provision, while a public
// discussion must retain a clear historical citation rather than fail or
// silently point at a replacement section.
export const communityCitations = mysqlTable(
  "community_citations",
  {
    id: primaryUuid(),
    questionId: uuid("question_id").references(() => communityQuestions.id, {
      onDelete: "cascade",
    }),
    answerId: uuid("answer_id").references(() => communityAnswers.id, {
      onDelete: "cascade",
    }),
    replyId: uuid("reply_id").references(() => communityReplies.id, {
      onDelete: "cascade",
    }),
    kind: varchar("kind", { length: 16 }).notNull(),
    sectionId: uuid("section_id"),
    sectionRevisionId: uuid("section_revision_id"),
    referenceDocumentId: uuid("reference_document_id").references(
      () => referenceDocuments.id,
      { onDelete: "restrict" },
    ),
    instrumentTitleSnapshot: text("instrument_title_snapshot").notNull(),
    lawSlugSnapshot: varchar("law_slug_snapshot", { length: 255 }),
    provisionLabelSnapshot: varchar("provision_label_snapshot", { length: 64 }),
    sectionNumberSnapshot: varchar("section_number_snapshot", { length: 64 }),
    sectionTitleSnapshot: text("section_title_snapshot"),
    documentTitleSnapshot: text("document_title_snapshot"),
    documentReferenceSnapshot: text("document_reference_snapshot"),
    sortOrder: int("sort_order").notNull(),
    createdAt,
  },
  (table) => [
    index("community_citations_question_index").on(table.questionId, table.sortOrder),
    index("community_citations_answer_index").on(table.answerId, table.sortOrder),
    index("community_citations_reply_index").on(table.replyId, table.sortOrder),
    index("community_citations_section_index").on(table.sectionId),
    index("community_citations_document_index").on(table.referenceDocumentId),
  ],
);

// Community trust badges are profile metadata; they are not authorization
// roles and cannot confer legal-drafting permissions.
export const communityProfiles = mysqlTable(
  "community_profiles",
  {
    userId: uuid("user_id")
      .notNull()
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    profession: varchar("profession", { length: 120 }),
    isVerifiedProfessional: boolean("is_verified_professional")
      .default(false)
      .notNull(),
    verificationNote: text("verification_note"),
    publicBio: text("public_bio"),
    updatedBy: uuid("updated_by").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt,
    updatedAt,
  },
);

export const communityProfileExpertise = mysqlTable(
  "community_profile_expertise",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => communityProfiles.userId, { onDelete: "cascade" }),
    expertise: varchar("expertise", { length: 120 }).notNull(),
    createdAt,
  },
  (table) => [
    primaryKey({ columns: [table.userId, table.expertise] }),
    index("community_profile_expertise_expertise_index").on(table.expertise),
  ],
);

export const communityReports = mysqlTable(
  "community_reports",
  {
    id: primaryUuid(),
    targetType: varchar("target_type", { length: 16 }).notNull(),
    targetId: uuid("target_id").notNull(),
    reporterId: uuid("reporter_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    reason: varchar("reason", { length: 48 }).notNull(),
    details: text("details"),
    status: varchar("status", { length: 24 }).default("OPEN").notNull(),
    resolvedBy: uuid("resolved_by").references(() => users.id, {
      onDelete: "set null",
    }),
    resolvedAt: dateTime("resolved_at"),
    createdAt,
    updatedAt,
  },
  (table) => [
    uniqueIndex("community_reports_target_reporter_unique").on(
      table.targetType,
      table.targetId,
      table.reporterId,
    ),
    index("community_reports_status_created_index").on(table.status, table.createdAt),
  ],
);

export const communityModerationActions = mysqlTable(
  "community_moderation_actions",
  {
    id: primaryUuid(),
    targetType: varchar("target_type", { length: 16 }).notNull(),
    targetId: uuid("target_id").notNull(),
    reportId: uuid("report_id").references(() => communityReports.id, {
      onDelete: "set null",
    }),
    action: varchar("action", { length: 32 }).notNull(),
    reason: text("reason").notNull(),
    moderatorId: uuid("moderator_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    createdAt,
  },
  (table) => [
    index("community_moderation_actions_target_index").on(
      table.targetType,
      table.targetId,
      table.createdAt,
    ),
    index("community_moderation_actions_moderator_index").on(
      table.moderatorId,
      table.createdAt,
    ),
  ],
);

// A compact audit stream drives rate limits and the authenticated user's
// workspace activity without conflating professional discussion with law.
export const communityActivity = mysqlTable(
  "community_activity",
  {
    id: primaryUuid(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    action: varchar("action", { length: 48 }).notNull(),
    targetType: varchar("target_type", { length: 24 }).notNull(),
    targetId: uuid("target_id"),
    metadata: json("metadata"),
    createdAt,
  },
  (table) => [
    index("community_activity_actor_action_created_index").on(
      table.actorId,
      table.action,
      table.createdAt,
    ),
    index("community_activity_target_created_index").on(
      table.targetType,
      table.targetId,
      table.createdAt,
    ),
  ],
);
