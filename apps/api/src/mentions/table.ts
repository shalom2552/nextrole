import { index, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns } from "../db/columns.js";

export const mentions = pgTable(
  "mentions",
  {
    ...baseColumns(),
    fromType: text("from_type").notNull(),
    fromId: uuid("from_id").notNull(),
    toType: text("to_type").notNull(),
    toId: uuid("to_id").notNull(),
  },
  (table) => [uniqueIndex("mentions_unique").on(table.fromId, table.toId), index("mentions_to_id").on(table.toId)],
);
