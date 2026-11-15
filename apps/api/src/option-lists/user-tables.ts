import { sql } from "drizzle-orm";
import { integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns, foreignKeyIndexes } from "../db/columns.js";
import { palette } from "./palette.js";
import { optionNameUnique } from "./table.js";

export const userListTitleUnique = "user_lists_title_unique";

// Built-in lists each have a table of their own; the user's lists share these two.
export const userLists = pgTable(
  "user_lists",
  {
    ...baseColumns(),
    title: text("title").notNull(),
  },
  (table) => [uniqueIndex(userListTitleUnique).on(sql`lower(${table.title})`)],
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
  (table) => [uniqueIndex(optionNameUnique("user_list_options")).on(table.listId, sql`lower(${table.name})`), ...foreignKeyIndexes("user_list_options", [table.color])],
);
