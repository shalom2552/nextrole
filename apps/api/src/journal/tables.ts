import { bigint, index, jsonb, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";
import { baseColumns } from "../db/columns.js";

export const changes = pgTable(
  "changes",
  {
    ...baseColumns(),
    label: text("label").notNull(),
    undoneAt: timestamp("undone_at", { withTimezone: true }),
  },
  (table) => [index("changes_created_at").on(table.createdAt)],
);

export const changeRows = pgTable(
  "change_rows",
  {
    ...baseColumns(),
    seq: bigint("seq", { mode: "number" }).generatedAlwaysAsIdentity(),
    changeId: uuid("change_id")
      .notNull()
      .references(() => changes.id, { onDelete: "cascade" }),
    tableName: text("table_name").notNull(),
    rowId: uuid("row_id").notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
  },
  (table) => [index("change_rows_change_seq").on(table.changeId, table.seq)],
);

export const journalTables = [changes, changeRows];
