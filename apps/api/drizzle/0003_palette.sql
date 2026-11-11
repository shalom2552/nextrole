CREATE TABLE "palette" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"hex" text NOT NULL,
	CONSTRAINT "palette_hex" CHECK ("palette"."hex" ~ '^#[0-9a-f]{6}$')
);
--> statement-breakpoint
CREATE UNIQUE INDEX "palette_name_unique" ON "palette" USING btree (lower("name"));