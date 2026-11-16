import { entityTypes } from "@jobtracker/shared";
import { sql } from "drizzle-orm";
import { jsonb, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { baseColumns, oneOf } from "../db/columns.js";

export const viewNameUnique = "saved_views_name_unique";

// `state` is kept as it was saved, even once it names fields gone since: undoing their delete brings them back.
export const savedViews = pgTable(
  "saved_views",
  {
    ...baseColumns(),
    entityType: text("entity_type").notNull(),
    name: text("name").notNull(),
    state: jsonb("state").$type<unknown>().notNull(),
  },
  (table) => [
    uniqueIndex(viewNameUnique).on(table.entityType, sql`lower(${table.name})`),
    oneOf("saved_views", table.entityType, entityTypes.map((type) => type.slug)),
  ],
);
