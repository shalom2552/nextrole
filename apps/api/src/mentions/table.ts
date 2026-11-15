import { entityTypes } from "@jobtracker/shared";
import { index, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns, oneOf } from "../db/columns.js";

const slugs = entityTypes.map((type) => type.slug);

export const mentions = pgTable(
  "mentions",
  {
    ...baseColumns(),
    fromType: text("from_type").notNull(),
    fromId: uuid("from_id").notNull(),
    toType: text("to_type").notNull(),
    toId: uuid("to_id").notNull(),
  },
  (table) => [
    uniqueIndex("mentions_unique").on(table.fromId, table.toId),
    index("mentions_to_id").on(table.toId),
    oneOf("mentions", table.fromType, slugs),
    oneOf("mentions", table.toType, slugs),
  ],
);
