CREATE TABLE "legal_families" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "title" text NOT NULL, "slug" text NOT NULL, "description" text, "created_by" uuid NOT NULL, "updated_by" uuid NOT NULL, "created_at" timestamp with time zone DEFAULT now() NOT NULL, "updated_at" timestamp with time zone DEFAULT now() NOT NULL);--> statement-breakpoint
ALTER TABLE "legal_families" ADD CONSTRAINT "legal_families_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "legal_families" ADD CONSTRAINT "legal_families_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "legal_families_slug_unique" ON "legal_families" USING btree ("slug");--> statement-breakpoint
ALTER TABLE "laws" ADD COLUMN "legal_family_id" uuid;--> statement-breakpoint
ALTER TABLE "laws" ADD COLUMN "instrument_type" text DEFAULT 'ACT' NOT NULL;--> statement-breakpoint
ALTER TABLE "laws" ADD COLUMN "instrument_year" text;--> statement-breakpoint
ALTER TABLE "laws" ADD COLUMN "provision_label" text DEFAULT 'Section' NOT NULL;--> statement-breakpoint
ALTER TABLE "laws" ADD CONSTRAINT "laws_legal_family_id_legal_families_id_fk" FOREIGN KEY ("legal_family_id") REFERENCES "public"."legal_families"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "section_links" ADD COLUMN "relationship_type" text DEFAULT 'RELATED' NOT NULL;--> statement-breakpoint
ALTER TABLE "section_links" ADD COLUMN "editor_description" text;--> statement-breakpoint
ALTER TABLE "section_links" ADD COLUMN "display_order" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE TABLE "editor_notes" ("id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL, "law_id" uuid NOT NULL, "section_id" uuid, "section_revision_id" uuid, "title" text, "content_json" jsonb NOT NULL, "content_text" text NOT NULL, "status" text DEFAULT 'DRAFT' NOT NULL, "display_order" integer DEFAULT 0 NOT NULL, "created_by" uuid NOT NULL, "updated_by" uuid NOT NULL, "published_by" uuid, "published_at" timestamp with time zone, "created_at" timestamp with time zone DEFAULT now() NOT NULL, "updated_at" timestamp with time zone DEFAULT now() NOT NULL);--> statement-breakpoint
ALTER TABLE "editor_notes" ADD CONSTRAINT "editor_notes_law_id_laws_id_fk" FOREIGN KEY ("law_id") REFERENCES "public"."laws"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editor_notes" ADD CONSTRAINT "editor_notes_section_id_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."sections"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editor_notes" ADD CONSTRAINT "editor_notes_section_revision_id_section_revisions_id_fk" FOREIGN KEY ("section_revision_id") REFERENCES "public"."section_revisions"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editor_notes" ADD CONSTRAINT "editor_notes_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editor_notes" ADD CONSTRAINT "editor_notes_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "editor_notes" ADD CONSTRAINT "editor_notes_published_by_users_id_fk" FOREIGN KEY ("published_by") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "editor_notes_law_section_index" ON "editor_notes" USING btree ("law_id", "section_id", "status");
