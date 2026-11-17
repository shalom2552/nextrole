CREATE TABLE "source_channels" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"color_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "source_id" uuid;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "referrer_id" uuid;--> statement-breakpoint
ALTER TABLE "applications" ADD COLUMN "referring_organization_id" uuid;--> statement-breakpoint
ALTER TABLE "source_channels" ADD CONSTRAINT "source_channels_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "source_channels_name_unique" ON "source_channels" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "source_channels_color_id" ON "source_channels" USING btree ("color_id");--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_source_id_source_channels_id_fk" FOREIGN KEY ("source_id") REFERENCES "public"."source_channels"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_referrer_id_contacts_id_fk" FOREIGN KEY ("referrer_id") REFERENCES "public"."contacts"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_referring_organization_id_organizations_id_fk" FOREIGN KEY ("referring_organization_id") REFERENCES "public"."organizations"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "applications_source_id" ON "applications" USING btree ("source_id");--> statement-breakpoint
CREATE INDEX "applications_referrer_id" ON "applications" USING btree ("referrer_id");--> statement-breakpoint
CREATE INDEX "applications_referring_organization_id" ON "applications" USING btree ("referring_organization_id");