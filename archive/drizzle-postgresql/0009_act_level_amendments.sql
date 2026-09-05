ALTER TABLE "amendments" ADD COLUMN "short_display_title" text;--> statement-breakpoint
ALTER TABLE "amendments" ADD COLUMN "amendment_year" text;--> statement-breakpoint
ALTER TABLE "amendments" ADD COLUMN "particulars" text;--> statement-breakpoint
ALTER TABLE "amendments" ADD COLUMN "gazette_publication_date" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "amendments" ADD COLUMN "status" text DEFAULT 'DRAFT' NOT NULL;--> statement-breakpoint
ALTER TABLE "amendments" ADD COLUMN "published_by" uuid;--> statement-breakpoint
ALTER TABLE "amendments" ADD COLUMN "published_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "amendments" ADD CONSTRAINT "amendments_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "amendment_actions" ADD COLUMN "chapter_id" uuid;--> statement-breakpoint
ALTER TABLE "amendment_actions" ADD COLUMN "insert_after_section_id" uuid;--> statement-breakpoint
ALTER TABLE "amendment_actions" ADD COLUMN "new_section_title" text;--> statement-breakpoint
ALTER TABLE "amendment_actions" ADD COLUMN "planned_content_json" jsonb;--> statement-breakpoint
ALTER TABLE "amendment_actions" ADD COLUMN "planned_content_text" text;--> statement-breakpoint
ALTER TABLE "amendment_actions" ADD COLUMN "citation_placement" text DEFAULT 'SECTION' NOT NULL;--> statement-breakpoint
ALTER TABLE "amendment_actions" ADD COLUMN "citation_anchor" jsonb;--> statement-breakpoint
ALTER TABLE "amendment_actions" ADD CONSTRAINT "amendment_actions_chapter_id_chapters_id_fk" FOREIGN KEY ("chapter_id") REFERENCES "public"."chapters"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "amendment_actions" ADD CONSTRAINT "amendment_actions_insert_after_section_id_sections_id_fk" FOREIGN KEY ("insert_after_section_id") REFERENCES "public"."sections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "section_revisions" ADD COLUMN "amendment_id" uuid;--> statement-breakpoint
ALTER TABLE "section_revisions" ADD CONSTRAINT "section_revisions_amendment_id_amendments_id_fk" FOREIGN KEY ("amendment_id") REFERENCES "public"."amendments"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
UPDATE "amendments" SET "particulars" = "description" WHERE "particulars" IS NULL;--> statement-breakpoint
UPDATE "amendments" AS amendment SET "status" = 'PUBLISHED'
WHERE EXISTS (
  SELECT 1 FROM "amendment_actions" AS action
  INNER JOIN "section_revisions" AS revision ON revision.id = action.resulting_revision_id
  WHERE action.amendment_id = amendment.id AND revision.status = 'PUBLISHED'
);--> statement-breakpoint
UPDATE "section_revisions" AS revision SET "amendment_id" = action.amendment_id
FROM "amendment_actions" AS action
WHERE action.resulting_revision_id = revision.id AND revision.amendment_id IS NULL;
