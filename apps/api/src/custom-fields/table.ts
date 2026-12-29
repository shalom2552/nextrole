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
    showOnCards: boolean("show_on_cards").notNull().default(false),
    showOnCalendar: boolean("show_on_calendar").notNull().default(false),
    kind: text("kind").notNull(),
    settings: jsonb("settings").$type<Record<string, unknown>>().notNull().default({}),
    userListId: uuid("user_list_id").references(() => userLists.id),
  },
  (table) => [
    uniqueIndex(fieldLabelUnique).on(table.entityType, sql`lower(${table.label})`),
    ...foreignKeyIndexes("custom_field_definitions", [table.userListId]),
    oneOf(
      "custom_field_definitions",
      table.entityType,
      entityTypes.map((type) => type.slug),
    ),
    oneOf("custom_field_definitions", table.kind, customFieldKinds),
  ],
);

export const installedStarterFields = pgTable(
  "installed_starter_fields",
  {
    ...baseColumns(),
    entityType: text("entity_type").notNull(),
    key: text("key").notNull(),
  },
  (table) => [
    uniqueIndex("installed_starter_fields_key").on(table.entityType, table.key),
    oneOf(
      "installed_starter_fields",
      table.entityType,
      entityTypes.map((type) => type.slug),
    ),
  ],
);
