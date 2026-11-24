import { pgTable, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { baseColumns } from "../db/columns.js";

export const notificationStates = pgTable(
  "notification_states",
  {
    ...baseColumns(),
    key: text("key").notNull(),
    kind: text("kind").notNull(),
    cause: text("cause").notNull(),
    readAt: timestamp("read_at", { withTimezone: true }),
    dismissedAt: timestamp("dismissed_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("notification_states_key").on(table.key)],
);
