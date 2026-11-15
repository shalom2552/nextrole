import { sql } from "drizzle-orm";
import { boolean, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns } from "../db/columns.js";
import { palette } from "./palette.js";

// Built-in lists each have a table of their own; the user's lists share these two.
export const userLists = pgTable(
  "user_lists",
  {
    ...baseColumns(),
    title: text("title").notNull(),
    colored: boolean("colored").notNull().default(false),
  },
  (table) => [uniqueIndex("user_lists_title_unique").on(sql`lower(${table.title})`)],
);

export const userListOptions = pgTable(
  "user_list_options",
  {
    ...baseColumns(),
    listId: uuid("list_id")
      .notNull()
      .references(() => userLists.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    position: integer("position").notNull(),
    color: uuid("color_id")
      .notNull()
      .references(() => palette.id),
  },
  (table) => [uniqueIndex("user_list_options_name_unique").on(table.listId, sql`lower(${table.name})`)],
);
