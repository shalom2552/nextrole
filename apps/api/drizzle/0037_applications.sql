CREATE TABLE "applications" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"custom" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"organization_id" uuid NOT NULL,
	"role" text,
	"stage_id" uuid NOT NULL,
	"location_id" uuid,
	"work_mode_id" uuid,
	"salary_amount" double precision,
	"salary_period" text,
	"posting" text,
	"notes" jsonb,
	"notes_text" text,
	CONSTRAINT "applications_salary_period_known" CHECK ("applications"."salary_period" IN ('year', 'month')),
	CONSTRAINT "applications_salary_pair" CHECK (("applications"."salary_amount" IS NULL) = ("applications"."salary_period" IS NULL))
);
--> statement-breakpoint
CREATE TABLE "work_modes" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"color_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "custom_field_definitions" DROP CONSTRAINT "custom_field_definitions_entity_type_known";--> statement-breakpoint
ALTER TABLE "mentions" DROP CONSTRAINT "mentions_from_type_known";--> statement-breakpoint
ALTER TABLE "mentions" DROP CONSTRAINT "mentions_to_type_known";--> statement-breakpoint
ALTER TABLE "saved_views" DROP CONSTRAINT "saved_views_entity_type_known";--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_organization_id_organizations_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_stage_id_stages_id_fk" FOREIGN KEY ("stage_id") REFERENCES "public"."stages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_location_id_locations_id_fk" FOREIGN KEY ("location_id") REFERENCES "public"."locations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "applications" ADD CONSTRAINT "applications_work_mode_id_work_modes_id_fk" FOREIGN KEY ("work_mode_id") REFERENCES "public"."work_modes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "work_modes" ADD CONSTRAINT "work_modes_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "applications_organization_id" ON "applications" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "applications_stage_id" ON "applications" USING btree ("stage_id");--> statement-breakpoint
CREATE INDEX "applications_location_id" ON "applications" USING btree ("location_id");--> statement-breakpoint
CREATE INDEX "applications_work_mode_id" ON "applications" USING btree ("work_mode_id");--> statement-breakpoint
CREATE UNIQUE INDEX "work_modes_name_unique" ON "work_modes" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "work_modes_color_id" ON "work_modes" USING btree ("color_id");--> statement-breakpoint
ALTER TABLE "custom_field_definitions" ADD CONSTRAINT "custom_field_definitions_entity_type_known" CHECK ("custom_field_definitions"."entity_type" IN ('organizations', 'contacts', 'applications'));--> statement-breakpoint
ALTER TABLE "mentions" ADD CONSTRAINT "mentions_from_type_known" CHECK ("mentions"."from_type" IN ('organizations', 'contacts', 'applications'));--> statement-breakpoint
ALTER TABLE "mentions" ADD CONSTRAINT "mentions_to_type_known" CHECK ("mentions"."to_type" IN ('organizations', 'contacts', 'applications'));--> statement-breakpoint
ALTER TABLE "saved_views" ADD CONSTRAINT "saved_views_entity_type_known" CHECK ("saved_views"."entity_type" IN ('organizations', 'contacts', 'applications'));