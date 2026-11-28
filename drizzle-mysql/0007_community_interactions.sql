CREATE TABLE IF NOT EXISTS `community_comments` (
	`id` varchar(36) NOT NULL,
	`question_id` varchar(36),
	`answer_id` varchar(36),
	`author_id` varchar(36) NOT NULL,
	`body_text` text NOT NULL,
	`status` varchar(24) NOT NULL DEFAULT 'PUBLISHED',
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_comments_id` PRIMARY KEY(`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_question_likes` (
	`question_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_question_likes_question_id_user_id_pk` PRIMARY KEY(`question_id`,`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_question_views` (
	`question_id` varchar(36) NOT NULL,
	`viewer_key` varchar(128) NOT NULL,
	`last_viewed_at` datetime(3) NOT NULL,
	CONSTRAINT `community_question_views_question_id_viewer_key_pk` PRIMARY KEY(`question_id`,`viewer_key`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `community_reply_votes` (
	`reply_id` varchar(36) NOT NULL,
	`user_id` varchar(36) NOT NULL,
	`value` int NOT NULL,
	`created_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`updated_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	CONSTRAINT `community_reply_votes_reply_id_user_id_pk` PRIMARY KEY(`reply_id`,`user_id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
ALTER TABLE `community_answer_helpful_votes` ADD `value` int DEFAULT 1 NOT NULL;
--> statement-breakpoint
CREATE INDEX `community_comments_question_created_index` ON `community_comments` (`question_id`,`status`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_comments_answer_created_index` ON `community_comments` (`answer_id`,`status`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_comments_author_created_index` ON `community_comments` (`author_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_question_likes_user_index` ON `community_question_likes` (`user_id`,`created_at`);
--> statement-breakpoint
CREATE INDEX `community_question_views_viewed_index` ON `community_question_views` (`last_viewed_at`);
--> statement-breakpoint
CREATE INDEX `community_reply_votes_user_index` ON `community_reply_votes` (`user_id`,`created_at`);
--> statement-breakpoint
ALTER TABLE `community_comments` ADD CONSTRAINT `community_comments_question_id_community_questions_id_fk` FOREIGN KEY (`question_id`) REFERENCES `community_questions`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_comments` ADD CONSTRAINT `community_comments_answer_id_community_answers_id_fk` FOREIGN KEY (`answer_id`) REFERENCES `community_answers`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_comments` ADD CONSTRAINT `community_comments_author_id_users_id_fk` FOREIGN KEY (`author_id`) REFERENCES `users`(`id`) ON DELETE restrict ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_question_likes` ADD CONSTRAINT `community_question_likes_question_id_community_questions_id_fk` FOREIGN KEY (`question_id`) REFERENCES `community_questions`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_question_likes` ADD CONSTRAINT `community_question_likes_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_question_views` ADD CONSTRAINT `community_question_views_question_id_community_questions_id_fk` FOREIGN KEY (`question_id`) REFERENCES `community_questions`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_reply_votes` ADD CONSTRAINT `community_reply_votes_reply_id_community_replies_id_fk` FOREIGN KEY (`reply_id`) REFERENCES `community_replies`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `community_reply_votes` ADD CONSTRAINT `community_reply_votes_user_id_users_id_fk` FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE cascade ON UPDATE no action;
