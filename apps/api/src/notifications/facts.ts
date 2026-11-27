import {
  clockSkewMs,
  type EntitySlug,
  happenedBy,
  interactionType,
  type NotificationFacts,
  plannedAsksForMs,
  plannedLeadMs,
  type Settings,
} from "@nextrole/shared";
import { and, gt, lt, lte, or, sql } from "drizzle-orm";
import { type EntityRegistration, registrationOf } from "../entities/registration.js";
import { interactionColumns } from "../interactions/happened.js";
import type { LoadWaiting } from "../interactions/waiting-list.js";
import type { JournalReader } from "../journal/journal.js";

export interface FactsSources {
  entities: readonly EntityRegistration[];
  waiting: LoadWaiting;
  settings: (db: JournalReader) => Promise<Settings>;
}

export type LoadFacts = (db: JournalReader, now: Date) => Promise<{ facts: NotificationFacts; settings: Settings }>;

export function notificationFacts({ entities, waiting, settings }: FactsSources): LoadFacts {
  const interactions = registrationOf(entities, interactionType.slug as EntitySlug).table;
  const { occurredAt } = interactionColumns({ table: interactions });

  const plannedRows = async (db: JournalReader, now: Date, lead: number) => {
    const reach = new Date(now.getTime() + lead).toISOString();
    const nextAfter = sql`(SELECT min(${occurredAt}) FROM ${interactions} WHERE ${occurredAt} > ${reach}::timestamptz)`;
    const passedSince = new Date(now.getTime() - plannedAsksForMs);
    const rows = await db
      .select({ id: interactions.id, occurredAt, updatedAt: interactions.updatedAt })
      .from(interactions)
      .where(
        or(
          and(gt(occurredAt, happenedBy(now)), lte(occurredAt, sql`coalesce(${nextAfter}, ${reach}::timestamptz)`)),
          and(gt(occurredAt, passedSince), lte(occurredAt, happenedBy(now)), lt(interactions.updatedAt, sql`${occurredAt} - ${`${clockSkewMs} milliseconds`}::interval`)),
        ),
      );
    return rows.map((row) => ({ id: row.id as string, occurredAt: (row.occurredAt as Date).toISOString(), updatedAt: (row.updatedAt as Date).toISOString() }));
  };

  return async (db, now) => {
    const current = await settings(db);
    const planned = await plannedRows(db, now, plannedLeadMs(current));
    const { list, interactionNames } = await waiting(db, now, current.quietDays, planned.map((row) => row.id));
    const plannedNamed = planned.flatMap((row) => {
      const name = interactionNames.get(row.id);
      return name === undefined ? [] : [{ ...row, name }];
    });
    return { facts: { waiting: list, planned: plannedNamed }, settings: current };
  };
}
