CREATE TABLE "stages" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"category" text DEFAULT 'active' NOT NULL,
	"color_id" uuid NOT NULL,
	CONSTRAINT "stages_category_known" CHECK ("stages"."category" IN ('open', 'active', 'won', 'lost'))
);
--> statement-breakpoint
ALTER TABLE "stages" ADD CONSTRAINT "stages_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "stages_name_unique" ON "stages" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "stages_color_id" ON "stages" USING btree ("color_id");