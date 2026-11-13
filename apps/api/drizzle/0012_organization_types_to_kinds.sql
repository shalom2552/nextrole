-- Custom SQL migration file, put your code below! ---- Renames in place so every option, link and setting keeps its value; undo history is renamed to match.
ALTER TABLE "organization_types" RENAME TO "organization_kinds";--> statement-breakpoint
ALTER INDEX "organization_types_pkey" RENAME TO "organization_kinds_pkey";--> statement-breakpoint
ALTER INDEX "organization_types_name_unique" RENAME TO "organization_kinds_name_unique";--> statement-breakpoint
ALTER TABLE "organization_kinds" RENAME CONSTRAINT "organization_types_color_id_palette_id_fk" TO "organization_kinds_color_id_palette_id_fk";--> statement-breakpoint
ALTER TABLE "organizations_types_links" RENAME TO "organizations_kinds_links";--> statement-breakpoint
ALTER INDEX "organizations_types_links_pkey" RENAME TO "organizations_kinds_links_pkey";--> statement-breakpoint
ALTER INDEX "organizations_types_links_unique" RENAME TO "organizations_kinds_links_unique";--> statement-breakpoint
ALTER TABLE "organizations_kinds_links" RENAME CONSTRAINT "organizations_types_links_option_id_organization_types_id_fk" TO "organizations_kinds_links_option_id_organization_kinds_id_fk";--> statement-breakpoint
ALTER TABLE "organizations_kinds_links" RENAME CONSTRAINT "organizations_types_links_record_id_organizations_id_fk" TO "organizations_kinds_links_record_id_organizations_id_fk";--> statement-breakpoint
ALTER TABLE "settings" RENAME COLUMN "organization_types_color" TO "organization_kinds_color";--> statement-breakpoint
UPDATE "change_rows" SET "table_name" = 'organization_kinds' WHERE "table_name" = 'organization_types';--> statement-breakpoint
UPDATE "change_rows" SET "table_name" = 'organizations_kinds_links' WHERE "table_name" = 'organizations_types_links';--> statement-breakpoint
UPDATE "change_rows" SET
  "before" = CASE WHEN "before" ? 'organization_types_color'
    THEN ("before" - 'organization_types_color') || jsonb_build_object('organization_kinds_color', "before" -> 'organization_types_color')
    ELSE "before" END,
  "after" = CASE WHEN "after" ? 'organization_types_color'
    THEN ("after" - 'organization_types_color') || jsonb_build_object('organization_kinds_color', "after" -> 'organization_types_color')
    ELSE "after" END
WHERE "table_name" = 'settings';--> statement-breakpoint
UPDATE "changes" SET "label" = replace("label", 'Organization type', 'Organization kind') WHERE "label" LIKE '%Organization type%';
