-- Custom SQL migration file, put your code below! ---- Renames in place so every option, link and setting keeps its value; undo history is renamed to match.
ALTER TABLE "contact_types" RENAME TO "contact_kinds";--> statement-breakpoint
ALTER INDEX "contact_types_pkey" RENAME TO "contact_kinds_pkey";--> statement-breakpoint
ALTER INDEX "contact_types_name_unique" RENAME TO "contact_kinds_name_unique";--> statement-breakpoint
ALTER TABLE "contact_kinds" RENAME CONSTRAINT "contact_types_color_id_palette_id_fk" TO "contact_kinds_color_id_palette_id_fk";--> statement-breakpoint
ALTER TABLE "contacts_types_links" RENAME TO "contacts_kinds_links";--> statement-breakpoint
ALTER INDEX "contacts_types_links_pkey" RENAME TO "contacts_kinds_links_pkey";--> statement-breakpoint
ALTER INDEX "contacts_types_links_unique" RENAME TO "contacts_kinds_links_unique";--> statement-breakpoint
ALTER TABLE "contacts_kinds_links" RENAME CONSTRAINT "contacts_types_links_option_id_contact_types_id_fk" TO "contacts_kinds_links_option_id_contact_kinds_id_fk";--> statement-breakpoint
ALTER TABLE "contacts_kinds_links" RENAME CONSTRAINT "contacts_types_links_record_id_contacts_id_fk" TO "contacts_kinds_links_record_id_contacts_id_fk";--> statement-breakpoint
ALTER TABLE "settings" RENAME COLUMN "contact_types_color" TO "contact_kinds_color";--> statement-breakpoint
UPDATE "change_rows" SET "table_name" = 'contact_kinds' WHERE "table_name" = 'contact_types';--> statement-breakpoint
UPDATE "change_rows" SET "table_name" = 'contacts_kinds_links' WHERE "table_name" = 'contacts_types_links';--> statement-breakpoint
UPDATE "change_rows" SET
  "before" = CASE WHEN "before" ? 'contact_types_color'
    THEN ("before" - 'contact_types_color') || jsonb_build_object('contact_kinds_color', "before" -> 'contact_types_color')
    ELSE "before" END,
  "after" = CASE WHEN "after" ? 'contact_types_color'
    THEN ("after" - 'contact_types_color') || jsonb_build_object('contact_kinds_color', "after" -> 'contact_types_color')
    ELSE "after" END
WHERE "table_name" = 'settings';--> statement-breakpoint
UPDATE "changes" SET "label" = replace("label", 'Contact type', 'Contact kind') WHERE "label" LIKE '%Contact type%';
