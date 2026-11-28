-- The database has historically defaulted to latin1. Change only the database
-- default for tables created after this migration; existing protected tables are
-- not changed by ALTER DATABASE. The package preflight pins the allowed target.
SET @guardian_law_database_name = DATABASE();
--> statement-breakpoint
SET @guardian_law_database_ddl = CONCAT('ALTER DATABASE `', REPLACE(@guardian_law_database_name, '`', '``'), '` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
--> statement-breakpoint
PREPARE guardian_law_database_default FROM @guardian_law_database_ddl;
--> statement-breakpoint
EXECUTE guardian_law_database_default;
--> statement-breakpoint
DEALLOCATE PREPARE guardian_law_database_default;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_activity` (
	`id` varchar(36) NOT NULL,
	`actor_id` varchar(36),
	`action` varchar(48) NOT NULL,
	`target_type` varchar(24) NOT NULL,
	`target_id` varchar(36),
	`metadata` json,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_activity_id` PRIMARY KEY(`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_answer_helpful_votes` (
	`answer_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_answer_helpful_votes_answer_id_user_id_pk` PRIMARY KEY(`answer_id`,`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_answers` (
	`id` varchar(36) NOT NULL,
	`question_id` varchar(36) NOT NULL,
	`author_id` varchar(36) NOT NULL,
	`body_json` json NOT NULL,
	`body_text` mediumtext NOT NULL,
	`status` varchar(24) NOT NULL DEFAULT 'PUBLISHED',
	`helpful_count` int NOT NULL DEFAULT 0,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_answers_id` PRIMARY KEY(`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_categories` (
	`id` varchar(36) NOT NULL,
	`name` varchar(120) NOT NULL,
	`slug` varchar(160) NOT NULL,
	`description` text,
	`sort_order` int NOT NULL DEFAULT 0,
	`is_active` boolean NOT NULL DEFAULT true,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `community_categories_slug_unique` UNIQUE(`slug`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
INSERT INTO `community_categories` (`id`, `name`, `slug`, `description`, `sort_order`, `is_active`) VALUES
  (UUID(), 'Company Law', 'company-law', 'Companies, directors, governance, and corporate compliance.', 10, true),
  (UUID(), 'Tax', 'tax', 'Income tax, VAT, customs, and tax procedure.', 20, true),
  (UUID(), 'Banking & Finance', 'banking-finance', 'Banking, NRB directions, lending, and financial compliance.', 30, true),
  (UUID(), 'Audit & Accounting', 'audit-accounting', 'Audit practice, accounting standards, and professional reporting.', 40, true),
  (UUID(), 'Employment & Labour', 'employment-labour', 'Employment, labour, and workplace compliance.', 50, true),
  (UUID(), 'General Practice', 'general-practice', 'Other practical Nepalese legal questions.', 90, true)
ON DUPLICATE KEY UPDATE `slug` = `slug`;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_citations` (
	`id` varchar(36) NOT NULL,
	`question_id` varchar(36),
	`answer_id` varchar(36),
	`reply_id` varchar(36),
	`kind` varchar(16) NOT NULL,
	`section_id` varchar(36),
	`section_revision_id` varchar(36),
	`reference_document_id` varchar(36),
	`instrument_title_snapshot` text NOT NULL,
	`law_slug_snapshot` varchar(255),
	`provision_label_snapshot` varchar(64),
	`section_number_snapshot` varchar(64),
	`section_title_snapshot` text,
	`document_title_snapshot` text,
	`document_reference_snapshot` text,
	`sort_order` int NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_citations_id` PRIMARY KEY(`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_moderation_actions` (
	`id` varchar(36) NOT NULL,
	`target_type` varchar(16) NOT NULL,
	`target_id` varchar(36) NOT NULL,
	`report_id` varchar(36),
	`action` varchar(32) NOT NULL,
	`reason` text NOT NULL,
	`moderator_id` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_moderation_actions_id` PRIMARY KEY(`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_profile_expertise` (
	`user_id` varchar(36) NOT NULL,
	`expertise` varchar(120) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_profile_expertise_user_id_expertise_pk` PRIMARY KEY(`user_id`,`expertise`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_profiles` (
	`user_id` varchar(36) NOT NULL,
	`profession` varchar(120),
	`is_verified_professional` boolean NOT NULL DEFAULT false,
	`verification_note` text,
	`public_bio` text,
	`updated_by` varchar(36),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_profiles_user_id` PRIMARY KEY(`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_question_follows` (
	`question_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_question_follows_question_id_user_id_pk` PRIMARY KEY(`question_id`,`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_question_tags` (
	`question_id` varchar(36) NOT NULL,
	`tag_id` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_question_tags_question_id_tag_id_pk` PRIMARY KEY(`question_id`,`tag_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_questions` (
	`id` varchar(36) NOT NULL,
	`slug` varchar(255) NOT NULL,
	`title` text NOT NULL,
	`body_json` json NOT NULL,
	`body_text` mediumtext NOT NULL,
	`category_id` varchar(36) NOT NULL,
	`author_id` varchar(36) NOT NULL,
	`status` varchar(24) NOT NULL DEFAULT 'PUBLISHED',
	`answer_count` int NOT NULL DEFAULT 0,
	`view_count` int NOT NULL DEFAULT 0,
	`last_activity_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_questions_id` PRIMARY KEY(`id`),
	CONSTRAINT `community_questions_slug_unique` UNIQUE(`slug`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_replies` (
	`id` varchar(36) NOT NULL,
	`answer_id` varchar(36) NOT NULL,
	`author_id` varchar(36) NOT NULL,
	`reply_to_user_id` varchar(36),
	`body_json` json NOT NULL,
	`body_text` mediumtext NOT NULL,
	`status` varchar(24) NOT NULL DEFAULT 'PUBLISHED',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_replies_id` PRIMARY KEY(`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_reports` (
	`id` varchar(36) NOT NULL,
	`target_type` varchar(16) NOT NULL,
	`target_id` varchar(36) NOT NULL,
	`reporter_id` varchar(36) NOT NULL,
	`reason` varchar(48) NOT NULL,
	`details` text,
	`status` varchar(24) NOT NULL DEFAULT 'OPEN',
	`resolved_by` varchar(36),
	`resolved_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_reports_id` PRIMARY KEY(`id`),
	CONSTRAINT `community_reports_target_reporter_unique` UNIQUE(`target_type`,`target_id`,`reporter_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_tags` (
	`id` varchar(36) NOT NULL,
	`name` varchar(80) NOT NULL,
	`slug` varchar(100) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_tags_id` PRIMARY KEY(`id`),
	CONSTRAINT `community_tags_slug_unique` UNIQUE(`slug`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `reference_documents` (
	`id` varchar(36) NOT NULL,
	`title` text NOT NULL,
	`slug` varchar(255) NOT NULL,
	`document_type` varchar(64) NOT NULL,
	`issuing_authority` varchar(255) NOT NULL,
	`reference_number` varchar(160),
	`issue_date` datetime(3),
	`effective_date` datetime(3),
	`legal_family_id` varchar(36),
	`related_law_id` varchar(36),
	`description` text,
	`official_url` text,
	`controlled_pdf_path` text,
	`status` varchar(24) NOT NULL DEFAULT 'DRAFT',
	`created_by` varchar(36) NOT NULL,
	`updated_by` varchar(36) NOT NULL,
	`published_at` datetime(3),
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `reference_documents_id` PRIMARY KEY(`id`),
	CONSTRAINT `reference_documents_slug_unique` UNIQUE(`slug`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
-- In the documented partial state these tables already exist as latin1. This
-- changes only new Community/reference tables, before any foreign key is added.
ALTER TABLE `community_activity` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_answer_helpful_votes` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_answers` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_categories` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_citations` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_moderation_actions` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_profile_expertise` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_profiles` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_question_follows` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_question_tags` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_questions` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_replies` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_reports` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_tags` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `reference_documents` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE INDEX `community_activity_actor_action_created_index` ON `community_activity` (`actor_id`,`action`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_activity_target_created_index` ON `community_activity` (`target_type`,`target_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_helpful_votes_user_index` ON `community_answer_helpful_votes` (`user_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_answers_question_status_created_index` ON `community_answers` (`question_id`,`status`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_answers_author_created_index` ON `community_answers` (`author_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_categories_active_order_index` ON `community_categories` (`is_active`,`sort_order`);
--> statement-breakpoint
CREATE INDEX `community_citations_question_index` ON `community_citations` (`question_id`,`sort_order`);
--> statement-breakpoint
CREATE INDEX `community_citations_answer_index` ON `community_citations` (`answer_id`,`sort_order`);
--> statement-breakpoint
CREATE INDEX `community_citations_reply_index` ON `community_citations` (`reply_id`,`sort_order`);
--> statement-breakpoint
CREATE INDEX `community_citations_section_index` ON `community_citations` (`section_id`);
--> statement-breakpoint
CREATE INDEX `community_citations_document_index` ON `community_citations` (`reference_document_id`);
--> statement-breakpoint
CREATE INDEX `community_moderation_actions_target_index` ON `community_moderation_actions` (`target_type`,`target_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_moderation_actions_moderator_index` ON `community_moderation_actions` (`moderator_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_profile_expertise_expertise_index` ON `community_profile_expertise` (`expertise`);
--> statement-breakpoint
CREATE INDEX `community_follows_user_created_index` ON `community_question_follows` (`user_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_question_tags_tag_index` ON `community_question_tags` (`tag_id`);
--> statement-breakpoint
CREATE INDEX `community_questions_category_status_activity_index` ON `community_questions` (`category_id`,`status`,`last_activity_at`);
--> statement-breakpoint
CREATE INDEX `community_questions_author_created_index` ON `community_questions` (`author_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_questions_status_answers_index` ON `community_questions` (`status`,`answer_count`);
--> statement-breakpoint
CREATE INDEX `community_replies_answer_status_created_index` ON `community_replies` (`answer_id`,`status`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_replies_author_created_index` ON `community_replies` (`author_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_reports_status_created_index` ON `community_reports` (`status`,`created_at`);
--> statement-breakpoint
CREATE INDEX `reference_documents_status_type_date_index` ON `reference_documents` (`status`,`document_type`,`issue_date`);
--> statement-breakpoint
CREATE INDEX `reference_documents_related_law_index` ON `reference_documents` (`related_law_id`);
--> statement-breakpoint
ALTER TABLE `community_activity` ADD CONSTRAINT `community_activity_actor_id_users_id_fk` FOREIGN KEY (`actor_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_answer_helpful_votes` ADD CONSTRAINT `community_answer_helpful_votes_answer_id_community_answers_id_fk` FOREIGN KEY (`answer_id`) REFERENCES `community_answers`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_answer_helpful_votes` ADD CONSTRAINT `community_answer_helpful_votes_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_answers` ADD CONSTRAINT `community_answers_question_id_community_questions_id_fk` FOREIGN KEY (`question_id`) REFERENCES `community_questions`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_answers` ADD CONSTRAINT `community_answers_author_id_users_id_fk` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_citations` ADD CONSTRAINT `community_citations_question_id_community_questions_id_fk` FOREIGN KEY (`question_id`) REFERENCES `community_questions`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_citations` ADD CONSTRAINT `community_citations_answer_id_community_answers_id_fk` FOREIGN KEY (`answer_id`) REFERENCES `community_answers`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_citations` ADD CONSTRAINT `community_citations_reply_id_community_replies_id_fk` FOREIGN KEY (`reply_id`) REFERENCES `community_replies`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_citations` ADD CONSTRAINT `community_citations_reference_document_id_reference_documents_id_fk` FOREIGN KEY (`reference_document_id`) REFERENCES `reference_documents`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_moderation_actions` ADD CONSTRAINT `community_moderation_actions_report_id_community_reports_id_fk` FOREIGN KEY (`report_id`) REFERENCES `community_reports`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_moderation_actions` ADD CONSTRAINT `community_moderation_actions_moderator_id_users_id_fk` FOREIGN KEY (`moderator_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_profile_expertise` ADD CONSTRAINT `community_profile_expertise_user_id_community_profiles_user_id_fk` FOREIGN KEY (`user_id`) REFERENCES `community_profiles`(`user_id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_profiles` ADD CONSTRAINT `community_profiles_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_profiles` ADD CONSTRAINT `community_profiles_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_question_follows` ADD CONSTRAINT `community_question_follows_question_id_community_questions_id_fk` FOREIGN KEY (`question_id`) REFERENCES `community_questions`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_question_follows` ADD CONSTRAINT `community_question_follows_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_question_tags` ADD CONSTRAINT `community_question_tags_question_id_community_questions_id_fk` FOREIGN KEY (`question_id`) REFERENCES `community_questions`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_question_tags` ADD CONSTRAINT `community_question_tags_tag_id_community_tags_id_fk` FOREIGN KEY (`tag_id`) REFERENCES `community_tags`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_questions` ADD CONSTRAINT `community_questions_category_id_community_categories_id_fk` FOREIGN KEY (`category_id`) REFERENCES `community_categories`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_questions` ADD CONSTRAINT `community_questions_author_id_users_id_fk` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_replies` ADD CONSTRAINT `community_replies_answer_id_community_answers_id_fk` FOREIGN KEY (`answer_id`) REFERENCES `community_answers`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_replies` ADD CONSTRAINT `community_replies_author_id_users_id_fk` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_replies` ADD CONSTRAINT `community_replies_reply_to_user_id_users_id_fk` FOREIGN KEY (`reply_to_user_id`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_reports` ADD CONSTRAINT `community_reports_reporter_id_users_id_fk` FOREIGN KEY (`reporter_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_reports` ADD CONSTRAINT `community_reports_resolved_by_users_id_fk` FOREIGN KEY (`resolved_by`) REFERENCES `users`(`id`) ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `reference_documents` ADD CONSTRAINT `reference_documents_legal_family_id_legal_families_id_fk` FOREIGN KEY (`legal_family_id`) REFERENCES `legal_families`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `reference_documents` ADD CONSTRAINT `reference_documents_related_law_id_laws_id_fk` FOREIGN KEY (`related_law_id`) REFERENCES `laws`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `reference_documents` ADD CONSTRAINT `reference_documents_created_by_users_id_fk` FOREIGN KEY (`created_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `reference_documents` ADD CONSTRAINT `reference_documents_updated_by_users_id_fk` FOREIGN KEY (`updated_by`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;
