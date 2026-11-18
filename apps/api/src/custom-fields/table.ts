import { customFieldKinds, entityTypes } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { boolean, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns, foreignKeyIndexes, oneOf } from "../db/columns.js";
import { userLists } from "../option-lists/user-tables.js";

export const fieldLabelUnique = "custom_field_definitions_label_unique";

export const customFieldDefinitions = pgTable(
  "custom_field_definitions",
  {
    ...baseColumns(),
    entityType: text("entity_type").notNull(),
    label: text("label").notNull(),
    position: integer("position").notNull(),
    showInTable: boolean("show_in_table").notNull().default(false),
    kind: text("kind").notNull(),
    settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
    // The user list in `settings.list`, kept as a key too so no undo or delete can leave the field without its list.
    userListId: uuid("user_list_id").references(() => userLists.id),
  },
  (table) => [
    uniqueIndex(fieldLabelUnique).on(table.entityType, sql`lower(${table.label})`),
    ...foreignKeyIndexes("custom_field_definitions", [table.userListId]),
    oneOf("custom_field_definitions", table.entityType, entityTypes.map((type) => type.slug)),
    oneOf("custom_field_definitions", table.kind, customFieldKinds),
  ],
);

// The starter fields already installed, by declared key: one made once is never made again, even when deleted.
export const installedStarterFields = pgTable(
  "installed_starter_fields",
  {
    ...baseColumns(),
    entityType: text("entity_type").notNull(),
    key: text("key").notNull(),
  },
  (table) => [
    uniqueIndex("installed_starter_fields_key").on(table.entityType, table.key),
    oneOf("installed_starter_fields", table.entityType, entityTypes.map((type) => type.slug)),
  ],
);
