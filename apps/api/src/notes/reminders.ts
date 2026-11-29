import { type EntitySlug, noteType, type OpenReminder, type Reminder, readReminder, type RemindersCut, type ReminderState, type Repeat, remindersPath, showMax } from "@nextrole/shared";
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
    open: and(isNotNull(at), or(eq(notes.state as PgColumn, "open" satisfies ReminderState), ne(notes.reminderRepeat as PgColumn, "never" satisfies Repeat))),
    fields: {
      id: notes.id,
      title,
      at,
      timed: notes.reminderTimed as PgColumn,
      repeat: notes.reminderRepeat as PgColumn,
      days: notes.reminderDays as PgColumn,
      anchor: notes.reminderAnchor as PgColumn,
    },
  };
}

type OpenRow = { id: unknown; title: unknown; at: unknown; timed: unknown; repeat: unknown; days: unknown; anchor: unknown };

function openReminder({ id, title, at, ...rest }: OpenRow): OpenReminder {
  return { id: id as string, title: title as string, ...(readReminder({ ...rest, at: (at as Date).toISOString() }) as Reminder) };
}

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
