ALTER TABLE "contacts" DROP CONSTRAINT "contacts_location_id_locations_id_fk";--> statement-breakpoint
ALTER TABLE "organizations" DROP CONSTRAINT "organizations_industry_id_industries_id_fk";--> statement-breakpoint
ALTER TABLE "organizations" DROP CONSTRAINT "organizations_size_id_company_sizes_id_fk";--> statement-breakpoint
ALTER TABLE "contacts" DROP COLUMN "location_id";--> statement-breakpoint
ALTER TABLE "organizations" DROP COLUMN "industry_id";--> statement-breakpoint
ALTER TABLE "organizations" DROP COLUMN "size_id";--> statement-breakpoint
ALTER TABLE "organizations" DROP COLUMN "website";--> statement-breakpoint
ALTER TABLE "organizations" DROP COLUMN "linkedin";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "organization_kinds_color";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "company_sizes_color";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "industries_color";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "locations_color";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "contact_kinds_color";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "contact_method_kinds_color";--> statement-breakpoint
ALTER TABLE "settings" DROP COLUMN "roles_color";--> statement-breakpoint
ALTER TABLE "user_lists" DROP COLUMN "colored";--> statement-breakpoint
ALTER TABLE "company_sizes" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "contact_kinds" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "contact_method_kinds" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "contacts_kinds_links" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "contacts_methods_values" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "industries" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "company_sizes" CASCADE;--> statement-breakpoint
DROP TABLE "contact_kinds" CASCADE;--> statement-breakpoint
DROP TABLE "contact_method_kinds" CASCADE;--> statement-breakpoint
DROP TABLE "contacts_kinds_links" CASCADE;--> statement-breakpoint
DROP TABLE "contacts_methods_values" CASCADE;--> statement-breakpoint
DROP TABLE "industries" CASCADE;
