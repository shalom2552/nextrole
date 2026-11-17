CREATE TABLE "contact_application_links" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"contact_id" uuid NOT NULL,
	"application_id" uuid NOT NULL,
	"role_id" uuid
);
--> statement-breakpoint
CREATE TABLE "hiring_roles" (
	"id" uuid PRIMARY KEY DEFAULT uuidv7() NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"color_id" uuid NOT NULL
);
--> statement-breakpoint
ALTER TABLE "contact_application_links" ADD CONSTRAINT "contact_application_links_contact_id_contacts_id_fk" FOREIGN KEY ("contact_id") REFERENCES "public"."contacts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_application_links" ADD CONSTRAINT "contact_application_links_application_id_applications_id_fk" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "contact_application_links" ADD CONSTRAINT "contact_application_links_role_id_hiring_roles_id_fk" FOREIGN KEY ("role_id") REFERENCES "public"."hiring_roles"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "hiring_roles" ADD CONSTRAINT "hiring_roles_color_id_palette_id_fk" FOREIGN KEY ("color_id") REFERENCES "public"."palette"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "contact_application_links_unique" ON "contact_application_links" USING btree ("contact_id","application_id");--> statement-breakpoint
CREATE INDEX "contact_application_links_application_id" ON "contact_application_links" USING btree ("application_id");--> statement-breakpoint
CREATE INDEX "contact_application_links_role_id" ON "contact_application_links" USING btree ("role_id");--> statement-breakpoint
CREATE UNIQUE INDEX "hiring_roles_name_unique" ON "hiring_roles" USING btree (lower("name"));--> statement-breakpoint
CREATE INDEX "hiring_roles_color_id" ON "hiring_roles" USING btree ("color_id");