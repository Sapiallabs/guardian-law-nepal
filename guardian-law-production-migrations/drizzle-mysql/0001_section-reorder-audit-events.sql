CREATE TABLE `section_reorder_audit_events` (
	`id` varchar(36) NOT NULL,
	`action` varchar(64) NOT NULL,
	`law_id` varchar(36) NOT NULL,
	`chapter_id` varchar(36) NOT NULL,
	`section_id` varchar(36) NOT NULL,
	`section_number` varchar(64) NOT NULL,
	`old_sort_order` int NOT NULL,
	`new_sort_order` int NOT NULL,
	`placement` varchar(16) NOT NULL,
	`target_section_id` varchar(36),
	`target_section_number` varchar(64),
	`changed_by` varchar(36) NOT NULL,
	`changed_at` datetime(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
	`metadata` json NOT NULL,
	CONSTRAINT `section_reorder_audit_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `section_reorder_audit_events` ENGINE = InnoDB, CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
--> statement-breakpoint
CREATE INDEX `section_reorder_audit_events_law_changed_index` ON `section_reorder_audit_events` (`law_id`,`changed_at`);--> statement-breakpoint
CREATE INDEX `section_reorder_audit_events_section_changed_index` ON `section_reorder_audit_events` (`section_id`,`changed_at`);--> statement-breakpoint
CREATE INDEX `section_reorder_audit_events_changed_by_index` ON `section_reorder_audit_events` (`changed_by`,`changed_at`);
