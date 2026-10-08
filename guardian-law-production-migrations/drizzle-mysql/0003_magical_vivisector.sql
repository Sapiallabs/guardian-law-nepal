ALTER TABLE `section_reorder_audit_events` MODIFY COLUMN `section_id` varchar(36);--> statement-breakpoint
ALTER TABLE `section_reorder_audit_events` MODIFY COLUMN `section_number` varchar(64);--> statement-breakpoint
ALTER TABLE `section_reorder_audit_events` MODIFY COLUMN `old_sort_order` int;--> statement-breakpoint
ALTER TABLE `section_reorder_audit_events` MODIFY COLUMN `new_sort_order` int;--> statement-breakpoint
ALTER TABLE `section_reorder_audit_events` MODIFY COLUMN `placement` varchar(16);