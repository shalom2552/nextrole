import { sql } from "drizzle-orm";
import { jsonb, pgTable, text, uniqueIndex } from "drizzle-orm/pg-core";
import { baseColumns } from "../db/columns.js";

export const dashboard = pgTable(
  "dashboard",
  {
    ...baseColumns(),
    preset: text("preset").notNull(),
    widgets: jsonb("widgets").$type<readonly unknown[]>().notNull(),
  },
  () => [uniqueIndex("dashboard_single_row").on(sql`(true)`)],
);
