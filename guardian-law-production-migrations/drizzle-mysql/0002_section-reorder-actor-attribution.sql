ALTER TABLE `section_reorder_audit_events` RENAME COLUMN `changed_by` TO `changed_by_user_id`;--> statement-breakpoint
DROP INDEX `section_reorder_audit_events_changed_by_index` ON `section_reorder_audit_events`;--> statement-breakpoint
CREATE INDEX `section_reorder_audit_events_changed_by_user_index` ON `section_reorder_audit_events` (`changed_by_user_id`,`changed_at`);