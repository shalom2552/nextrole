import {
  dayMs,
  type EntitySlug,
  noteType,
  type OpenReminder,
  type Reminder,
  readReminder,
  type RemindersCut,
  type ReminderState,
  type Repeat,
  reminderOrder,
  remindersPath,
  showMax,
} from "@nextrole/shared";
import { and, eq, isNotNull, ne, or, type SQL } from "drizzle-orm";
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
  const at = column(keys.at);
  const repeat = column(keys.repeat);
  const state = notes.state as PgColumn;
  return {
    notes,
    at,
    open: and(isNotNull(at), or(eq(state, "open" satisfies ReminderState), ne(repeat, "never" satisfies Repeat))) as SQL,
    done: and(isNotNull(at), eq(repeat, "never" satisfies Repeat), eq(state, "done" satisfies ReminderState)) as SQL,
    columns: Object.fromEntries(Object.values(keys).map((key) => [key, column(key)])),
    read: (row: Row): Reminder | null => readReminder(kindPart(field).read(field, row)),
  };
}

function openReminders(registrations: readonly EntityRegistration[]) {
  const { notes, at, open, columns, read } = noteReminder(registrations);
  return {
    notes,
    at,
    open: and(live(notes), open),
    fields: { id: notes.id, title: notes.title as PgColumn, ...columns },
    toOpen: (row: Row): OpenReminder => ({ id: row.id as string, title: row.title as string, ...(read(row) as Reminder) }),
  };
}

export function reminderLoader(registrations: readonly EntityRegistration[]): LoadReminders {
  const { notes, at, open, fields, toOpen } = openReminders(registrations);
  return async (db, now) => {
    const rows = await db
      .select(fields)
      .from(notes)
      .where(and(open, dueOrNext(notes, at, open, new Date(now.getTime() + dayMs).toISOString())));
    return rows.map(toOpen);
  };
}

export function reminderRoutes(db: Db, registrations: readonly EntityRegistration[]) {
  const { notes, open, fields, toOpen } = openReminders(registrations);
  return async (app: FastifyInstance) => {
    app.get(remindersPath, async (): Promise<RemindersCut> => {
      const rows = await db.select(fields).from(notes).where(open);
      return { reminders: rows.map(toOpen).toSorted(reminderOrder).slice(0, showMax), total: rows.length };
    });
  };
}
