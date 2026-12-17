import { entityTypes } from "@nextrole/shared";
import { sql } from "drizzle-orm";
import { integer, jsonb, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { baseColumns, oneOf } from "../db/columns.js";

export const viewNameUnique = "saved_views_name_unique";

export const savedViews = pgTable(
  "saved_views",
  {
    ...baseColumns(),
    entityType: text("entity_type").notNull(),
    key: text("key"),
    name: text("name").notNull(),
    position: integer("position").notNull().default(0),
    state: jsonb("state").$type<unknown>().notNull(),
  },
  (table) => [
    uniqueIndex(viewNameUnique).on(table.entityType, sql`lower(${table.name})`).where(sql`${table.key} is null`),
    uniqueIndex("saved_views_key_unique").on(table.entityType, table.key),
    oneOf(
      "saved_views",
      table.entityType,
      entityTypes.map((type) => type.slug),
    ),
  ],
);
