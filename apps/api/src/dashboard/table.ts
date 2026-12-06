import { sql } from "drizzle-orm";
import { jsonb, pgTable, uniqueIndex } from "drizzle-orm/pg-core";
import { baseColumns } from "../db/columns.js";

export const dashboard = pgTable(
  "dashboard",
  {
    ...baseColumns(),
    layout: jsonb("layout").notNull(),
  },
  () => [uniqueIndex("dashboard_single_row").on(sql`(true)`)],
);
