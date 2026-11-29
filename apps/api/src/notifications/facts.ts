import {
  clockSkewMs,
  type EntitySlug,
  happenedBy,
  interactionType,
  noteType,
  type NotificationFacts,
  type OpenReminder,
  plannedAsksForMs,
  plannedLeadMs,
  type ReminderState,
  type Repeat,
  type Settings,
} from "@nextrole/shared";
import { and, eq, gt, isNotNull, lt, lte, ne, or, type SQL, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { interactionColumns } from "../interactions/happened.js";
import type { LoadWaiting } from "../interactions/waiting-list.js";
import type { JournalReader } from "../journal/journal.js";

export interface FactsSources {
  entities: readonly EntityRegistration[];
  waiting: LoadWaiting;
  settings: (db: JournalReader) => Promise<Settings>;
}

function dueOrNext(table: PgTable, column: PgColumn, where: SQL | undefined, from: string): SQL {
  const nextAfter = sql`(SELECT min(${column}) FROM ${table} WHERE ${and(where, gt(column, sql`${from}::timestamptz`))})`;
  return lte(column, sql`coalesce(${nextAfter}, ${from}::timestamptz)`);
}

export type LoadFacts = (db: JournalReader, now: Date) => Promise<{ facts: NotificationFacts; settings: Settings }>;

export function notificationFacts({ entities, waiting, settings }: FactsSources): LoadFacts {
  const interactions = registrationOf(entities, interactionType.slug as EntitySlug).table;
  const { occurredAt } = interactionColumns({ table: interactions });

  const notes = registrationOf(entities, noteType.slug as EntitySlug).table;
  const reminderAt = notes.reminderAt as PgColumn;
  const open = and(isNotNull(reminderAt), or(eq(notes.state as PgColumn, "open" satisfies ReminderState), ne(notes.repeat as PgColumn, "never" satisfies Repeat)));

  const reminderRows = async (db: JournalReader, now: Date): Promise<OpenReminder[]> => {
    const rows = await db
      .select({ id: notes.id, title: notes.title as PgColumn, at: reminderAt, timed: notes.reminderTimed as PgColumn, repeat: notes.repeat as PgColumn })
      .from(notes)
      .where(and(open, dueOrNext(notes, reminderAt, open, now.toISOString())));
    return rows.map((row) => ({ id: row.id as string, title: row.title as string, at: (row.at as Date).toISOString(), timed: row.timed === true, repeat: row.repeat as Repeat }));
  };

  const plannedRows = async (db: JournalReader, now: Date, lead: number) => {
    const reach = new Date(now.getTime() + lead).toISOString();
    const passedSince = new Date(now.getTime() - plannedAsksForMs);
    const rows = await db
      .select({ id: interactions.id, occurredAt, updatedAt: interactions.updatedAt })
      .from(interactions)
      .where(
        or(
          and(gt(occurredAt, happenedBy(now)), dueOrNext(interactions, occurredAt, undefined, reach)),
          and(gt(occurredAt, passedSince), lte(occurredAt, happenedBy(now)), lt(interactions.updatedAt, sql`${occurredAt} - ${`${clockSkewMs} milliseconds`}::interval`)),
        ),
      );
    return rows.map((row) => ({ id: row.id as string, occurredAt: (row.occurredAt as Date).toISOString(), updatedAt: (row.updatedAt as Date).toISOString() }));
  };

  const plannedAndWaiting = async (db: JournalReader, now: Date, current: Settings) => {
    const planned = await plannedRows(db, now, plannedLeadMs(current));
    const { list, interactionNames } = await waiting(db, now, current.quietDays, planned.map((row) => row.id));
    const plannedNamed = planned.flatMap((row) => {
      const name = interactionNames.get(row.id);
      return name === undefined ? [] : [{ ...row, name }];
    });
    return { waiting: list, planned: plannedNamed };
  };

  return async (db, now) => {
    const current = await settings(db);
    const [reminders, rest] = await Promise.all([reminderRows(db, now), plannedAndWaiting(db, now, current)]);
    return { facts: { ...rest, reminders }, settings: current };
  };
}
