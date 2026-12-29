import { boolean, index, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { baseColumns } from "../db/columns.js";

export const externalCalendars = pgTable(
  "external_calendars",
  {
    ...baseColumns(),
    name: text("name").notNull(),
    url: text("url").notNull(),
    source: text("source").notNull(),
    host: text("host").notNull(),
    etag: text("etag"),
    lastModified: text("last_modified"),
    lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
    lastSyncedAt: timestamp("last_synced_at", { withTimezone: true }),
    lastError: text("last_error"),
  },
  (table) => [uniqueIndex("external_calendars_url").on(table.url)],
);

export const externalCalendarEvents = pgTable(
  "external_calendar_events",
  {
    ...baseColumns(),
    calendarId: uuid("calendar_id")
      .notNull()
      .references(() => externalCalendars.id, { onDelete: "cascade" }),
    uid: text("uid").notNull(),
    title: text("title").notNull(),
    startAt: timestamp("start_at", { withTimezone: true }).notNull(),
    endAt: timestamp("end_at", { withTimezone: true }).notNull(),
    allDay: boolean("all_day").notNull().default(false),
    location: text("location"),
    description: text("description"),
    url: text("url"),
  },
  (table) => [index("external_calendar_events_calendar").on(table.calendarId), index("external_calendar_events_range").on(table.startAt, table.endAt)],
);
