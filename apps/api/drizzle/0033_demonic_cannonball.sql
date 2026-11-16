CREATE TABLE "contact_kinds" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"color_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contacts" ADD COLUMN "kind_id" uuid;--> statement-breakpoint
ALTER TABLE "contact_kinds" ADD CONSTRAINT "contact_kinds_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "contact_kinds_name_unique" ON "contact_kinds" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "contact_kinds_color_id" ON "contact_kinds" USING btree ("color_id");--> statement-breakpoint
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_kind_id_contact_kinds_id_fk" FOREIGN KEY ("kind_id") REFERENCES "public"."contact_kinds"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "contacts_kind_id" ON "contacts" USING btree ("kind_id");