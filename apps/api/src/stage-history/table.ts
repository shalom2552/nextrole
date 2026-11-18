import { index, pgTable, timestamp, uuid } from "drizzle-orm/pg-core";
import { baseColumns, foreignKeyIndexes } from "../db/columns.js";
import type { EntityTable } from "../entities/table.js";
import { stages } from "../option-lists/parts.js";

const name = "application_stage_history";

// Made from the Applications table, which `entities/parts.ts` builds, so that file can list it among their own tables.
export function stageHistoryTable(applications: EntityTable) {
  return pgTable(
    name,
    {
      ...baseColumns(),
      applicationId: uuid("application_id")
        .notNull()
        .references(() => applications.id, { onDelete: "cascade" }),
      stageId: uuid("stage_id")
        .notNull()
        .references(() => stages.id),
      enteredAt: timestamp("entered_at", { withTimezone: true }).notNull(),
    },
    (table) => [index(`${name}_application_id_entered_at`).on(table.applicationId, table.enteredAt), ...foreignKeyIndexes(name, [table.stageId])],
  );
}
