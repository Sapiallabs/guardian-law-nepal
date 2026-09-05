ALTER TABLE "section_revisions" ADD COLUMN "revision_reason" text DEFAULT 'INITIAL' NOT NULL;--> statement-breakpoint
ALTER TABLE "section_revisions" ADD COLUMN "correction_note" text;--> statement-breakpoint
ALTER TABLE "section_revisions" ADD CONSTRAINT "section_revisions_reason_check" CHECK ("revision_reason" IN ('INITIAL', 'LEGAL_CHANGE', 'CORRECTION', 'LEGACY_UNCLASSIFIED'));--> statement-breakpoint
WITH ranked_published AS (
  SELECT id, row_number() OVER (PARTITION BY section_id ORDER BY published_at NULLS LAST, revision_number) AS published_rank
  FROM section_revisions
  WHERE status = 'PUBLISHED'
)
UPDATE section_revisions AS revision
SET revision_reason = 'INITIAL'
FROM ranked_published
WHERE revision.id = ranked_published.id AND ranked_published.published_rank = 1;--> statement-breakpoint
UPDATE section_revisions AS revision
SET revision_reason = 'LEGAL_CHANGE'
FROM amendment_actions AS action
WHERE action.resulting_revision_id = revision.id;--> statement-breakpoint
WITH ranked_published AS (
  SELECT id, row_number() OVER (PARTITION BY section_id ORDER BY published_at NULLS LAST, revision_number) AS published_rank
  FROM section_revisions
  WHERE status = 'PUBLISHED'
)
UPDATE section_revisions AS revision
SET revision_reason = 'LEGACY_UNCLASSIFIED'
FROM ranked_published
WHERE revision.id = ranked_published.id
  AND ranked_published.published_rank > 1
  AND revision.revision_reason = 'INITIAL';
