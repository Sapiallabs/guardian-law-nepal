CREATE TABLE `accounts` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`provider_id` varchar(255) NOT NULL,
	`issuer` varchar(255) NOT NULL,
	`account_id` varchar(255) NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expires_at` datetime(3),
	`refresh_token_expires_at` datetime(3),
	`scope` text,
	`password` text,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `accounts_id` PRIMARY KEY(`id`),
	CONSTRAINT `accounts_issuer_account_id_unique` UNIQUE(`issuer`,`account_id`)
);
--> statement-breakpoint
CREATE TABLE `amendment_actions` (
	`id` varchar(36) NOT NULL,
	`amendment_id` varchar(36) NOT NULL,
	`action_type` varchar(32) NOT NULL,
	`section_id` varchar(36),
	`chapter_id` varchar(36),
	`insert_after_section_id` varchar(36),
	`resulting_revision_id` varchar(36),
	`previous_section_number` varchar(64),
	`new_section_number` varchar(64),
	`new_section_title` text,
	`description` text,
	`planned_content_json` json,
	`planned_content_text` mediumtext,
	`citation_placement` varchar(32) NOT NULL DEFAULT 'SECTION',
	`citation_anchor` json,
	`sort_order` int NOT NULL,
	`created_by` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `amendment_actions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `amendments` (
	`id` varchar(36) NOT NULL,
	`law_id` varchar(36) NOT NULL,
	`title` text NOT NULL,
	`short_display_title` text,
	`amendment_year` varchar(32),
	`reference` text,
	`description` text,
	`particulars` text,
	`publication_date` datetime(3),
	`gazette_publication_date` datetime(3),
	`effective_date` datetime(3),
	`status` varchar(32) NOT NULL DEFAULT 'DRAFT',
	`created_by` varchar(36) NOT NULL,
	`updated_by` varchar(36) NOT NULL,
	`published_by` varchar(36),
	`published_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `amendments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `annotation_comments` (
	`id` varchar(36) NOT NULL,
	`annotation_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`comment_content` text NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `annotation_comments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `annotations` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`section_id` varchar(36) NOT NULL,
	`section_revision_id` varchar(36) NOT NULL,
	`selected_text` text NOT NULL,
	`anchor` json NOT NULL,
	`note_content` text,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `annotations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `bookmarks` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`section_id` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `bookmarks_id` PRIMARY KEY(`id`),
	CONSTRAINT `bookmarks_user_section_unique` UNIQUE(`user_id`,`section_id`)
);
--> statement-breakpoint
CREATE TABLE `chapters` (
	`id` varchar(36) NOT NULL,
	`law_id` varchar(36) NOT NULL,
	`chapter_number` varchar(64),
	`title` text,
	`sort_order` int NOT NULL,
	`created_by` varchar(36) NOT NULL,
	`updated_by` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `chapters_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `editor_notes` (
	`id` varchar(36) NOT NULL,
	`law_id` varchar(36) NOT NULL,
	`section_id` varchar(36),
	`section_revision_id` varchar(36),
	`title` text,
	`content_json` json NOT NULL,
	`content_text` mediumtext NOT NULL,
	`status` varchar(32) NOT NULL DEFAULT 'DRAFT',
	`display_order` int NOT NULL DEFAULT 0,
	`created_by` varchar(36) NOT NULL,
	`updated_by` varchar(36) NOT NULL,
	`published_by` varchar(36),
	`published_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `editor_notes_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `laws` (
	`id` varchar(36) NOT NULL,
	`title` text NOT NULL,
	`short_title` text,
	`slug` varchar(255) NOT NULL,
	`description` text,
	`legal_family_id` varchar(36),
	`instrument_type` varchar(32) NOT NULL DEFAULT 'ACT',
	`instrument_year` varchar(32),
	`provision_label` varchar(64) NOT NULL DEFAULT 'Section',
	`status` varchar(32) NOT NULL DEFAULT 'DRAFT',
	`created_by` varchar(36) NOT NULL,
	`updated_by` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `laws_id` PRIMARY KEY(`id`),
	CONSTRAINT `laws_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `legal_families` (
	`id` varchar(36) NOT NULL,
	`title` text NOT NULL,
	`slug` varchar(255) NOT NULL,
	`description` text,
	`created_by` varchar(36) NOT NULL,
	`updated_by` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `legal_families_id` PRIMARY KEY(`id`),
	CONSTRAINT `legal_families_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `permissions` (
	`id` varchar(36) NOT NULL,
	`key` varchar(191) NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `permissions_id` PRIMARY KEY(`id`),
	CONSTRAINT `permissions_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `recent_views` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`section_id` varchar(36) NOT NULL,
	`section_revision_id` varchar(36),
	`viewed_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `recent_views_id` PRIMARY KEY(`id`),
	CONSTRAINT `recent_views_user_section_unique` UNIQUE(`user_id`,`section_id`)
);
--> statement-breakpoint
CREATE TABLE `role_permissions` (
	`role_id` varchar(36) NOT NULL,
	`permission_id` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `role_permissions_role_id_permission_id_pk` PRIMARY KEY(`role_id`,`permission_id`)
);
--> statement-breakpoint
CREATE TABLE `roles` (
	`id` varchar(36) NOT NULL,
	`key` varchar(191) NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`system_role` boolean NOT NULL DEFAULT false,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `roles_id` PRIMARY KEY(`id`),
	CONSTRAINT `roles_key_unique` UNIQUE(`key`)
);
--> statement-breakpoint
CREATE TABLE `section_links` (
	`id` varchar(36) NOT NULL,
	`source_section_id` varchar(36) NOT NULL,
	`target_section_id` varchar(36) NOT NULL,
	`relationship_type` varchar(32) NOT NULL DEFAULT 'RELATED',
	`link_text` text NOT NULL,
	`editor_description` text,
	`display_order` int NOT NULL DEFAULT 0,
	`created_by` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `section_links_id` PRIMARY KEY(`id`),
	CONSTRAINT `section_links_source_target_unique` UNIQUE(`source_section_id`,`target_section_id`)
);
--> statement-breakpoint
CREATE TABLE `section_revisions` (
	`id` varchar(36) NOT NULL,
	`section_id` varchar(36) NOT NULL,
	`revision_number` int NOT NULL,
	`status` varchar(32) NOT NULL DEFAULT 'DRAFT',
	`content_json` json NOT NULL,
	`content_text` mediumtext NOT NULL,
	`change_note` text,
	`revision_reason` varchar(32) NOT NULL DEFAULT 'INITIAL',
	`correction_note` text,
	`amendment_id` varchar(36),
	`created_by` varchar(36) NOT NULL,
	`updated_by` varchar(36) NOT NULL,
	`published_by` varchar(36),
	`published_at` datetime(3),
	`effective_date` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `section_revisions_id` PRIMARY KEY(`id`),
	CONSTRAINT `section_revisions_section_revision_unique` UNIQUE(`section_id`,`revision_number`),
	CONSTRAINT `section_revisions_reason_check` CHECK(`section_revisions`.`revision_reason` in ('INITIAL', 'LEGAL_CHANGE', 'CORRECTION', 'LEGACY_UNCLASSIFIED'))
);
--> statement-breakpoint
CREATE TABLE `sections` (
	`id` varchar(36) NOT NULL,
	`law_id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`section_number` varchar(64) NOT NULL,
	`title` text NOT NULL,
	`sort_order` int NOT NULL,
	`status` varchar(32) NOT NULL DEFAULT 'DRAFT',
	`current_published_revision_id` varchar(36),
	`created_by` varchar(36) NOT NULL,
	`updated_by` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sections_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`token` varchar(255) NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`ip_address` text,
	`user_agent` text,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `sessions_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `user_roles` (
	`user_id` varchar(36) NOT NULL,
	`role_id` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `user_roles_user_id_role_id_pk` PRIMARY KEY(`user_id`,`role_id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` varchar(36) NOT NULL,
	`name` text NOT NULL,
	`email` varchar(255) NOT NULL,
	`email_verified` boolean NOT NULL DEFAULT false,
	`image` text,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email_unique` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE TABLE `verifications` (
	`id` varchar(36) NOT NULL,
	`identifier` varchar(255) NOT NULL,
	`value` text NOT NULL,
	`expires_at` datetime(3) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `verifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `accounts` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `amendment_actions` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `amendments` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `annotation_comments` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `annotations` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `bookmarks` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `chapters` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `editor_notes` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `laws` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `legal_families` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `permissions` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `recent_views` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `role_permissions` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `roles` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `section_links` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `section_revisions` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `sections` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `sessions` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `user_roles` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `users` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `verifications` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `accounts` ADD CONSTRAINT `accounts_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `amendment_actions` ADD CONSTRAINT `amendment_actions_amendment_id_amendments_id_fk` FOREIGN KEY (`amendment_id`) REFERENCES `amendments`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `amendment_actions` ADD CONSTRAINT `amendment_actions_section_id_sections_id_fk` FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `amendment_actions` ADD CONSTRAINT `amendment_actions_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `amendment_actions` ADD CONSTRAINT `amendment_actions_insert_after_section_id_sections_id_fk` FOREIGN KEY (`insert_after_section_id`) REFERENCES `sections`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `amendment_actions` ADD CONSTRAINT `amendment_actions_resulting_revision_id_section_revisions_id_fk` FOREIGN KEY (`resulting_revision_id`) REFERENCES `section_revisions`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `amendment_actions` ADD CONSTRAINT `amendment_actions_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `amendments` ADD CONSTRAINT `amendments_law_id_laws_id_fk` FOREIGN KEY (`law_id`) REFERENCES `laws`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `amendments` ADD CONSTRAINT `amendments_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `amendments` ADD CONSTRAINT `amendments_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `amendments` ADD CONSTRAINT `amendments_published_by_users_id_fk` FOREIGN KEY (`published_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `annotation_comments` ADD CONSTRAINT `annotation_comments_annotation_id_annotations_id_fk` FOREIGN KEY (`annotation_id`) REFERENCES `annotations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `annotation_comments` ADD CONSTRAINT `annotation_comments_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `annotations` ADD CONSTRAINT `annotations_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `annotations` ADD CONSTRAINT `annotations_section_id_sections_id_fk` FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `annotations` ADD CONSTRAINT `annotations_section_revision_id_section_revisions_id_fk` FOREIGN KEY (`section_revision_id`) REFERENCES `section_revisions`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bookmarks` ADD CONSTRAINT `bookmarks_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `bookmarks` ADD CONSTRAINT `bookmarks_section_id_sections_id_fk` FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `chapters` ADD CONSTRAINT `chapters_law_id_laws_id_fk` FOREIGN KEY (`law_id`) REFERENCES `laws`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `chapters` ADD CONSTRAINT `chapters_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `chapters` ADD CONSTRAINT `chapters_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `editor_notes` ADD CONSTRAINT `editor_notes_law_id_laws_id_fk` FOREIGN KEY (`law_id`) REFERENCES `laws`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `editor_notes` ADD CONSTRAINT `editor_notes_section_id_sections_id_fk` FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `editor_notes` ADD CONSTRAINT `editor_notes_section_revision_id_section_revisions_id_fk` FOREIGN KEY (`section_revision_id`) REFERENCES `section_revisions`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `editor_notes` ADD CONSTRAINT `editor_notes_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `editor_notes` ADD CONSTRAINT `editor_notes_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `editor_notes` ADD CONSTRAINT `editor_notes_published_by_users_id_fk` FOREIGN KEY (`published_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `laws` ADD CONSTRAINT `laws_legal_family_id_legal_families_id_fk` FOREIGN KEY (`legal_family_id`) REFERENCES `legal_families`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `laws` ADD CONSTRAINT `laws_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `laws` ADD CONSTRAINT `laws_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `legal_families` ADD CONSTRAINT `legal_families_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `legal_families` ADD CONSTRAINT `legal_families_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `recent_views` ADD CONSTRAINT `recent_views_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `recent_views` ADD CONSTRAINT `recent_views_section_id_sections_id_fk` FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `recent_views` ADD CONSTRAINT `recent_views_section_revision_id_section_revisions_id_fk` FOREIGN KEY (`section_revision_id`) REFERENCES `section_revisions`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `role_permissions` ADD CONSTRAINT `role_permissions_permission_id_permissions_id_fk` FOREIGN KEY (`permission_id`) REFERENCES `permissions`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `section_links` ADD CONSTRAINT `section_links_source_section_id_sections_id_fk` FOREIGN KEY (`source_section_id`) REFERENCES `sections`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `section_links` ADD CONSTRAINT `section_links_target_section_id_sections_id_fk` FOREIGN KEY (`target_section_id`) REFERENCES `sections`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `section_links` ADD CONSTRAINT `section_links_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `section_revisions` ADD CONSTRAINT `section_revisions_section_id_sections_id_fk` FOREIGN KEY (`section_id`) REFERENCES `sections`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `section_revisions` ADD CONSTRAINT `section_revisions_amendment_id_amendments_id_fk` FOREIGN KEY (`amendment_id`) REFERENCES `amendments`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `section_revisions` ADD CONSTRAINT `section_revisions_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `section_revisions` ADD CONSTRAINT `section_revisions_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `section_revisions` ADD CONSTRAINT `section_revisions_published_by_users_id_fk` FOREIGN KEY (`published_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sections` ADD CONSTRAINT `sections_law_id_laws_id_fk` FOREIGN KEY (`law_id`) REFERENCES `laws`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sections` ADD CONSTRAINT `sections_chapter_id_chapters_id_fk` FOREIGN KEY (`chapter_id`) REFERENCES `chapters`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sections` ADD CONSTRAINT `sections_current_published_revision_id_section_revisions_id_fk` FOREIGN KEY (`current_published_revision_id`) REFERENCES `section_revisions`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sections` ADD CONSTRAINT `sections_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sections` ADD CONSTRAINT `sections_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `sessions` ADD CONSTRAINT `sessions_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `user_roles` ADD CONSTRAINT `user_roles_role_id_roles_id_fk` FOREIGN KEY (`role_id`) REFERENCES `roles`(`id`) ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `accounts_user_id_index` ON `accounts` (`user_id`);--> statement-breakpoint
CREATE INDEX `amendment_actions_amendment_order_index` ON `amendment_actions` (`amendment_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `amendment_actions_section_index` ON `amendment_actions` (`section_id`);--> statement-breakpoint
CREATE INDEX `amendments_law_date_index` ON `amendments` (`law_id`,`effective_date`);--> statement-breakpoint
CREATE INDEX `annotation_comments_annotation_index` ON `annotation_comments` (`annotation_id`);--> statement-breakpoint
CREATE INDEX `annotation_comments_user_index` ON `annotation_comments` (`user_id`);--> statement-breakpoint
CREATE INDEX `annotations_user_revision_index` ON `annotations` (`user_id`,`section_revision_id`);--> statement-breakpoint
CREATE INDEX `annotations_section_index` ON `annotations` (`section_id`);--> statement-breakpoint
CREATE INDEX `bookmarks_user_created_index` ON `bookmarks` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `chapters_law_order_index` ON `chapters` (`law_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `editor_notes_law_section_index` ON `editor_notes` (`law_id`,`section_id`,`status`);--> statement-breakpoint
CREATE INDEX `recent_views_user_viewed_index` ON `recent_views` (`user_id`,`viewed_at`);--> statement-breakpoint
CREATE INDEX `section_links_target_index` ON `section_links` (`target_section_id`);--> statement-breakpoint
CREATE INDEX `section_revisions_section_status_index` ON `section_revisions` (`section_id`,`status`);--> statement-breakpoint
CREATE INDEX `sections_chapter_order_index` ON `sections` (`chapter_id`,`sort_order`);--> statement-breakpoint
CREATE INDEX `sections_law_index` ON `sections` (`law_id`);--> statement-breakpoint
CREATE INDEX `sections_law_section_number_index` ON `sections` (`law_id`,`section_number`);--> statement-breakpoint
CREATE INDEX `sections_section_number_index` ON `sections` (`section_number`);--> statement-breakpoint
CREATE INDEX `sessions_user_id_index` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE INDEX `user_roles_role_id_index` ON `user_roles` (`role_id`);--> statement-breakpoint
CREATE INDEX `verifications_identifier_index` ON `verifications` (`identifier`);--> statement-breakpoint
ALTER TABLE `laws` ADD FULLTEXT INDEX `laws_title_short_title_fulltext` (`title`, `short_title`);--> statement-breakpoint
ALTER TABLE `sections` ADD FULLTEXT INDEX `sections_title_fulltext` (`title`);--> statement-breakpoint
ALTER TABLE `section_revisions` ADD FULLTEXT INDEX `section_revisions_content_text_fulltext` (`content_text`);
