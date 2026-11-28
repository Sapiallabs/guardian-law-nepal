INSERT INTO `permissions` (`id`, `key`, `name`, `description`) VALUES
  (UUID(), 'community:manage-profiles', 'Manage Community profiles', 'Verify professional profiles and manage expertise badges.'),
  (UUID(), 'community:manage-reference-documents', 'Manage Reference Documents', 'Register, update, and publish official Community reference documents.'),
  (UUID(), 'community:moderate', 'Moderate Community', 'Review reports and hide or restore Community content.')
ON DUPLICATE KEY UPDATE `key` = `key`;
--> statement-breakpoint
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT `roles`.`id`, `permissions`.`id`
FROM `roles`
INNER JOIN `permissions`
  ON `permissions`.`key` IN (
    'community:manage-profiles',
    'community:manage-reference-documents',
    'community:moderate'
  )
WHERE `roles`.`key` = 'super-admin';
