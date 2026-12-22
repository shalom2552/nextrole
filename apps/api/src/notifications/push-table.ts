import { sql } from "drizzle-orm";
import { index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns } from "../db/columns.js";

export const pushConfig = pgTable(
  "push_config",
  {
    ...baseColumns(),
    publicKey: text("public_key").notNull(),
    privateKey: text("private_key").notNull(),
    subject: text("subject").notNull(),
  },
  () => [uniqueIndex("push_config_single_row").on(sql`(true)`)],
);

export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    ...baseColumns(),
    endpoint: text("endpoint").notNull(),
    p256dh: text("p256dh").notNull(),
    auth: text("auth").notNull(),
    timeZone: text("time_zone").notNull(),
    failures: integer("failures").notNull().default(0),
    lastFailedAt: timestamp("last_failed_at", { withTimezone: true }),
  },
  (table) => [uniqueIndex("push_subscriptions_endpoint").on(table.endpoint)],
);

export const pushDeliveries = pgTable(
  "push_deliveries",
  {
    ...baseColumns(),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => pushSubscriptions.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    cause: text("cause").notNull(),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }).notNull(),
  },
  (table) => [uniqueIndex("push_deliveries_subscription_key_cause").on(table.subscriptionId, table.key, table.cause), index("push_deliveries_delivered_at").on(table.deliveredAt)],
);
