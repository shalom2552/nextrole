CREATE TABLE "installed_starter_fields" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"entity_type" text NOT NULL,
	"key" text NOT NULL,
	CONSTRAINT "installed_starter_fields_entity_type_known" CHECK ("installed_starter_fields"."entity_type" IN ('organizations', 'contacts', 'applications'))
);
--> statement-breakpoint
CREATE UNIQUE INDEX "installed_starter_fields_key" ON "installed_starter_fields" USING btree ("entity_type","key");