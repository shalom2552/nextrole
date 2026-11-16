CREATE TABLE "saved_views" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"entity_type" text NOT NULL,
	"name" text NOT NULL,
	"state" jsonb NOT NULL,
	CONSTRAINT "saved_views_entity_type_known" CHECK ("saved_views"."entity_type" IN ('organizations', 'contacts'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "saved_views_name_unique" ON "saved_views" USING btree ("entity_type",lower("name"));