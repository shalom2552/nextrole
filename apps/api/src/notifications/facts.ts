import { clockSkewMs, type EntitySlug, happenedBy, interactionType, type NotificationFacts, plannedAsksForMs, plannedLeadMs, type Settings } from "@nextrole/shared";
import { and, gt, lt, lte, or, type SQL, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { LoadBlockAlerts } from "../calendar/block-alerts.js";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { interactionColumns } from "../interactions/happened.js";
import type { LoadWaiting } from "../interactions/waiting-list.js";
import type { JournalReader } from "../journal/journal.js";
import type { LoadReminders } from "../notes/reminders.js";
import { live } from "../entities/table.js";

interface FactsSources {
  entities: readonly EntityRegistration[];
  waiting: LoadWaiting;
  reminders: LoadReminders;
  blocks: LoadBlockAlerts;
  settings: (db: JournalReader) => Promise<Settings>;
}

export function dueOrNext(table: PgTable, column: PgColumn, where: SQL | undefined, from: string): SQL {
  const nextAfter = sql`(SELECT min(${column}) FROM ${table} WHERE ${and(where, gt(column, sql`${from}::timestamptz`))})`;
  return lte(column, sql`coalesce(${nextAfter}, ${from}::timestamptz)`);
}

export type LoadFacts = (db: JournalReader, now: Date) => Promise<{ facts: NotificationFacts; settings: Settings }>;

export function notificationFacts({ entities, waiting, reminders, blocks, settings }: FactsSources): LoadFacts {
  const interactions = registrationOf(entities, interactionType.slug as EntitySlug).table;
  const { occurredAt } = interactionColumns({ table: interactions });
  const liveInteractions = live(interactions);

  const plannedRows = async (db: JournalReader, now: Date, lead: number) => {
    const reach = new Date(now.getTime() + lead).toISOString();
    const passedSince = new Date(now.getTime() - plannedAsksForMs);
    const rows = await db
      .select({ id: interactions.id, occurredAt, updatedAt: interactions.updatedAt })
      .from(interactions)
      .where(
        and(
          liveInteractions,
          or(
            and(gt(occurredAt, happenedBy(now)), dueOrNext(interactions, occurredAt, liveInteractions, reach)),
            and(gt(occurredAt, passedSince), lte(occurredAt, happenedBy(now)), lt(interactions.updatedAt, sql`${occurredAt} - ${`${clockSkewMs} milliseconds`}::interval`)),
          ),
        ),
      );
    return rows.map((row) => ({ id: row.id as string, occurredAt: (row.occurredAt as Date).toISOString(), updatedAt: (row.updatedAt as Date).toISOString() }));
  };

  const plannedAndWaiting = async (db: JournalReader, now: Date, current: Settings) => {
    const planned = await plannedRows(db, now, plannedLeadMs(current));
    const { list, interactionNames } = await waiting(
      db,
      now,
      current.quietDays,
      planned.map((row) => row.id),
    );
    const plannedNamed = planned.flatMap((row) => {
      const name = interactionNames.get(row.id);
      return name === undefined ? [] : [{ ...row, name }];
    });
    return { waiting: list, planned: plannedNamed };
  };

  return async (db, now) => {
    const current = await settings(db);
    const open = await reminders(db, now);
    return { facts: { ...(await plannedAndWaiting(db, now, current)), reminders: open, blocks: await blocks(db, now) }, settings: current };
  };
}
