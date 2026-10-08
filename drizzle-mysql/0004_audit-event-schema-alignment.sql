-- 0003 made the five originally NOT NULL reorder fields nullable, but it did
-- not comprehensively normalize installations that were created with an older
-- enum/check based action definition.  Administrative chapter events do not
-- have a section placement, so all reorder-only fields must remain nullable.
--
-- Drop only CHECK constraints that reference action before converting action
-- to varchar. This accommodates an older hand-created action enum/check
-- without touching unrelated audit constraints or any audit rows.
SET @guardian_law_action_check_clauses = (
  SELECT GROUP_CONCAT(
    CONCAT(
      'DROP CONSTRAINT `',
      REPLACE(table_constraints.CONSTRAINT_NAME, '`', '``'),
      '`'
    )
    ORDER BY table_constraints.CONSTRAINT_NAME
    SEPARATOR ', '
  )
  FROM information_schema.TABLE_CONSTRAINTS AS table_constraints
  INNER JOIN information_schema.CHECK_CONSTRAINTS AS check_constraints
    ON check_constraints.CONSTRAINT_SCHEMA = table_constraints.CONSTRAINT_SCHEMA
    AND check_constraints.CONSTRAINT_NAME = table_constraints.CONSTRAINT_NAME
  WHERE table_constraints.CONSTRAINT_SCHEMA = DATABASE()
    AND table_constraints.TABLE_NAME = 'section_reorder_audit_events'
    AND table_constraints.CONSTRAINT_TYPE = 'CHECK'
    AND LOWER(check_constraints.CHECK_CLAUSE) LIKE '%action%'
);
--> statement-breakpoint
SET @guardian_law_audit_schema_sql = CONCAT(
  'ALTER TABLE `section_reorder_audit_events` ',
  IFNULL(CONCAT(@guardian_law_action_check_clauses, ', '), ''),
  'MODIFY COLUMN `action` varchar(64) NOT NULL, ',
  'MODIFY COLUMN `section_id` varchar(36) NULL, ',
  'MODIFY COLUMN `section_number` varchar(64) NULL, ',
  'MODIFY COLUMN `old_sort_order` int NULL, ',
  'MODIFY COLUMN `new_sort_order` int NULL, ',
  'MODIFY COLUMN `placement` varchar(16) NULL, ',
  'MODIFY COLUMN `target_section_id` varchar(36) NULL, ',
  'MODIFY COLUMN `target_section_number` varchar(64) NULL'
);
--> statement-breakpoint
PREPARE guardian_law_audit_schema_statement FROM @guardian_law_audit_schema_sql;
--> statement-breakpoint
EXECUTE guardian_law_audit_schema_statement;
--> statement-breakpoint
DEALLOCATE PREPARE guardian_law_audit_schema_statement;
