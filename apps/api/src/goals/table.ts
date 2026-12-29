import { sql } from "drizzle-orm";
import { boolean, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns } from "../db/columns.js";

export const goalNameUnique = "goals_name_unique";

export const goals = pgTable(
  "goals",
  {
    ...baseColumns(),
    name: text("name").notNull(),
    number: integer("number").notNull(),
    on: boolean("on").notNull().default(true),
  },
  (table) => [uniqueIndex(goalNameUnique).on(sql`lower(${table.name})`)],
);

export const goalTicks = pgTable(
  "goal_ticks",
  {
    ...baseColumns(),
    goalId: uuid("goal_id")
      .notNull()
      .references(() => goals.id, { onDelete: "cascade" }),
  },
  (table) => [index("goal_ticks_goal_id").on(table.goalId, table.createdAt)],
);
