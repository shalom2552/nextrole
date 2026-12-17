import { index, pgTable, uuid } from "drizzle-orm/pg-core";
import { baseColumns } from "../db/columns.js";

export const taskTicks = pgTable("task_ticks", { ...baseColumns(), taskId: uuid("task_id").notNull() }, (table) => [
  index("task_ticks_task_id").on(table.taskId, table.createdAt),
  index("task_ticks_created_at").on(table.createdAt),
]);
