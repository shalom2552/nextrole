import { type EntitySlug, noteType, type OpenReminder, type Reminder, readReminder, type RemindersCut, type ReminderState, type Repeat, reminderOrder, remindersPath, showMax } from "@nextrole/shared";
import { and, asc, eq, isNotNull, ne, or, sql } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { kindPart, type Row, reminderKeys } from "../entities/kinds.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { JournalReader } from "../journal/journal.js";
import { dueOrNext } from "../notifications/facts.js";
import { live } from "../entities/table.js";

export type LoadReminders = (db: JournalReader, now: Date) => Promise<OpenReminder[]>;

export function noteReminder(registrations: readonly EntityRegistration[]) {
  const notes = registrationOf(registrations, noteType.slug as EntitySlug).table;
  const field = noteType.fields.find((candidate) => candidate.kind === "reminder");
  if (!field) throw new Error("notes have no reminder field");
  const keys = reminderKeys(field);
  const column = (key: string) => notes[key] as PgColumn;
  return {
    notes,
    at: column(keys.at),
    repeat: column(keys.repeat),
    columns: Object.fromEntries(Object.values(keys).map((key) => [key, column(key)])),
    read: (row: Row): Reminder | null => readReminder(kindPart(field).read(field, row)),
  };
}

function openReminders(registrations: readonly EntityRegistration[]) {
  const { notes, at, repeat, columns, read } = noteReminder(registrations);
  const title = notes.title as PgColumn;
  return {
    notes,
    at,
    title,
    open: and(live(notes), isNotNull(at), or(eq(notes.state as PgColumn, "open" satisfies ReminderState), ne(repeat, "never" satisfies Repeat))),
    fields: { id: notes.id, title, ...columns },
    toOpen: (row: Row): OpenReminder => ({ id: row.id as string, title: row.title as string, ...(read(row) as Reminder) }),
  };
}

export function reminderLoader(registrations: readonly EntityRegistration[]): LoadReminders {
  const { notes, at, open, fields, toOpen } = openReminders(registrations);
  return async (db, now) => {
    const rows = await db
      .select(fields)
      .from(notes)
      .where(and(open, dueOrNext(notes, at, open, now.toISOString())));
    return rows.map(toOpen);
  };
}

export function reminderRoutes(db: Db, registrations: readonly EntityRegistration[]) {
  const { notes, at, title, open, fields, toOpen } = openReminders(registrations);
  return async (app: FastifyInstance) => {
    app.get(remindersPath, async (): Promise<RemindersCut> => {
      const rows = await db
        .select({ ...fields, total: sql<number>`count(*) over ()`.mapWith(Number) })
        .from(notes)
        .where(open)
        .orderBy(asc(at), asc(title), asc(notes.id))
        .limit(showMax);
      return { reminders: rows.map(toOpen).toSorted(reminderOrder), total: rows[0]?.total ?? 0 };
    });
  };
}
