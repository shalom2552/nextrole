-- Custom SQL migration file, put your code below! ---- Renames the link table in place so every link keeps its value; undo history is renamed to match.
ALTER TABLE "organizations_kinds_links" RENAME TO "organizations_kind_links";--> statement-breakpoint
ALTER INDEX "organizations_kinds_links_pkey" RENAME TO "organizations_kind_links_pkey";--> statement-breakpoint
ALTER INDEX "organizations_kinds_links_unique" RENAME TO "organizations_kind_links_unique";--> statement-breakpoint
ALTER TABLE "organizations_kind_links" RENAME CONSTRAINT "organizations_kinds_links_option_id_organization_kinds_id_fk" TO "organizations_kind_links_option_id_organization_kinds_id_fk";--> statement-breakpoint
ALTER TABLE "organizations_kind_links" RENAME CONSTRAINT "organizations_kinds_links_record_id_organizations_id_fk" TO "organizations_kind_links_record_id_organizations_id_fk";--> statement-breakpoint
UPDATE "change_rows" SET "table_name" = 'organizations_kind_links' WHERE "table_name" = 'organizations_kinds_links';
