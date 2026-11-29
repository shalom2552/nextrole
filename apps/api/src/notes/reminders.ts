import { type EntitySlug, noteType, type OpenReminder, readRepeatDay, readWeekdays, type RemindersCut, type ReminderState, type Repeat, remindersPath, showMax } from "@nextrole/shared";
import { and, asc, eq, isNotNull, ne, or, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { JournalReader } from "../journal/journal.js";
import { dueOrNext } from "../notifications/facts.js";

export type LoadReminders = (db: JournalReader, now: Date) => Promise<OpenReminder[]>;

function openReminders(registrations: readonly EntityRegistration[]) {
  const notes = registrationOf(registrations, noteType.slug as EntitySlug).table;
  const at = notes.reminderAt as PgColumn;
  const title = notes.title as PgColumn;
  return {
    notes,
    at,
    title,
    open: and(isNotNull(at), or(eq(notes.state as PgColumn, "open" satisfies ReminderState), ne(notes.repeat as PgColumn, "never" satisfies Repeat))),
    fields: { id: notes.id, title, at, timed: notes.reminderTimed as PgColumn, repeat: notes.repeat as PgColumn, repeatDay: notes.repeatDay as PgColumn, weekdays: notes.weekdays as PgColumn },
  };
}

type OpenRow = { id: unknown; title: unknown; at: unknown; timed: unknown; repeat: unknown; repeatDay: unknown; weekdays: unknown };

const openReminder = (row: OpenRow): OpenReminder => ({
  id: row.id as string,
  title: row.title as string,
  at: (row.at as Date).toISOString(),
  timed: row.timed === true,
  repeat: row.repeat as Repeat,
  repeatDay: readRepeatDay(row.repeatDay),
  weekdays: readWeekdays(row.weekdays),
});

export function reminderLoader(registrations: readonly EntityRegistration[]): LoadReminders {
  const { notes, at, open, fields } = openReminders(registrations);
  return async (db, now) => {
    const rows = await db
      .select(fields)
      .from(notes)
      .where(and(open, dueOrNext(notes, at, open, now.toISOString())));
    return rows.map(openReminder);
  };
}

export function reminderRoutes(db: Db, registrations: readonly EntityRegistration[]) {
  const { notes, at, title, open, fields } = openReminders(registrations);
  return async (app: FastifyInstance) => {
    app.get(remindersPath, async (): Promise<RemindersCut> => {
      const rows = await db
        .select({ ...fields, total: sql<number>`count(*) over ()`.mapWith(Number) })
        .from(notes)
        .where(open)
        .orderBy(asc(at), asc(title), asc(notes.id))
        .limit(showMax);
      return { reminders: rows.map(openReminder), total: rows[0]?.total ?? 0 };
    });
  };
}
