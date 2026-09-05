CREATE TABLE "annotation_comments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "annotation_id" uuid NOT NULL,
  "user_id" uuid NOT NULL,
  "comment_content" text NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
ALTER TABLE "annotation_comments" ADD CONSTRAINT "annotation_comments_annotation_id_annotations_id_fk" FOREIGN KEY ("annotation_id") REFERENCES "public"."annotations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "annotation_comments" ADD CONSTRAINT "annotation_comments_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "annotation_comments_annotation_index" ON "annotation_comments" USING btree ("annotation_id");--> statement-breakpoint
CREATE INDEX "annotation_comments_user_index" ON "annotation_comments" USING btree ("user_id");--> statement-breakpoint
INSERT INTO "annotation_comments" ("annotation_id", "user_id", "comment_content")
SELECT "id", "user_id", "note_content"
FROM "annotations"
WHERE NULLIF(btrim("note_content"), '') IS NOT NULL;
