import { type EntitySlug, noteType, type OpenReminder, type RemindersDue, type ReminderState, type Repeat, remindersDue, remindersDuePath } from "@nextrole/shared";
import { and, eq, isNotNull, ne, or } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import type { FastifyInstance } from "fastify";
import type { Db } from "../db/database.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import type { JournalReader } from "../journal/journal.js";
import { dueOrNext } from "../notifications/facts.js";

export type LoadReminders = (db: JournalReader, now: Date) => Promise<OpenReminder[]>;

export function reminderLoader(registrations: readonly EntityRegistration[]): LoadReminders {
  const notes = registrationOf(registrations, noteType.slug as EntitySlug).table;
  const reminderAt = notes.reminderAt as PgColumn;
  const open = and(isNotNull(reminderAt), or(eq(notes.state as PgColumn, "open" satisfies ReminderState), ne(notes.repeat as PgColumn, "never" satisfies Repeat)));

  return async (db, now) => {
    const rows = await db
      .select({ id: notes.id, title: notes.title as PgColumn, at: reminderAt, timed: notes.reminderTimed as PgColumn, repeat: notes.repeat as PgColumn })
      .from(notes)
      .where(and(open, dueOrNext(notes, reminderAt, open, now.toISOString())));
    return rows.map((row) => ({ id: row.id as string, title: row.title as string, at: (row.at as Date).toISOString(), timed: row.timed === true, repeat: row.repeat as Repeat }));
  };
}

export function reminderDueRoutes(db: Db, load: LoadReminders, now: () => Date) {
  return async (app: FastifyInstance) => {
    app.get(remindersDuePath, async (): Promise<RemindersDue> => {
      const at = now();
      return remindersDue(await load(db, at), at);
    });
  };
}
