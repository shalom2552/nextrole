CREATE TABLE "organization_types" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"can_employ" boolean DEFAULT false NOT NULL,
	"color_id" uuid NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organizations" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"website" text,
	"linkedin" text,
	"location" text,
	"notes" jsonb,
	"notes_text" text
);
--> statement-breakpoint
CREATE TABLE "organizations_types_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"record_id" uuid NOT NULL,
	"option_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "organization_types" ADD CONSTRAINT "organization_types_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations_types_links" ADD CONSTRAINT "organizations_types_links_record_id_organizations_id_fk" FOREIGN KEY ("record_id") REFERENCES "public"."organizations"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organizations_types_links" ADD CONSTRAINT "organizations_types_links_option_id_organization_types_id_fk" FOREIGN KEY ("option_id") REFERENCES "public"."organization_types"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "organization_types_name_unique" ON "organization_types" USING btree (lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "organizations_types_links_unique" ON "organizations_types_links" USING btree ("record_id","option_id");