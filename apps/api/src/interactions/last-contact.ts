import type { ThreadInteraction, ThreadOutlook } from "@nextrole/shared";
import { desc, eq, inArray, sql } from "drizzle-orm";
import { inBatches } from "../db/batches.js";
import type { ComputedReader, SharedRead } from "../entities/registration.js";
import type { EntityTables } from "../entities/table.js";
import { happened, interactionColumns } from "./happened.js";

export type Thread = SharedRead<ReadonlyMap<string, ThreadOutlook>>;

export function latestInteractions(interactions: () => EntityTables, key: string): Thread {
  return async (db, ids, now) => {
    const { table, relationLink } = interactions();
    const link = relationLink(key);
    const { occurredAt, kind, direction } = interactionColumns(interactions());
    const past = happened(occurredAt, now);
    const rows = await inBatches(ids, 1, (batch) =>
      db
        .selectDistinctOn([link.targetId], {
          target: link.targetId,
          id: table.id,
          occurredAt,
          kind,
          direction,
          past: sql<boolean>`${past}`,
          planned: sql<boolean>`bool_or(NOT ${past}) OVER (PARTITION BY ${link.targetId})`,
          nextPlanned: sql<Date | null>`min(${occurredAt}) FILTER (WHERE NOT ${past}) OVER (PARTITION BY ${link.targetId})`.mapWith(occurredAt),
        })
        .from(link)
        .innerJoin(table, eq(table.id, link.recordId))
        .where(inArray(link.targetId, batch))
        .orderBy(link.targetId, desc(past), desc(occurredAt), desc(table.id)),
    );
    return new Map(
      rows.map((row): [string, ThreadOutlook] => [
        row.target as string,
        {
          last: row.past
            ? { id: row.id as string, occurredAt: (row.occurredAt as Date).toISOString(), kind: row.kind as ThreadInteraction["kind"], direction: row.direction as ThreadInteraction["direction"] }
            : null,
          planned: row.planned,
          nextPlanned: row.nextPlanned ? (row.nextPlanned as Date).toISOString() : null,
        },
      ]),
    );
  };
}

export function lastContact(thread: Thread): ComputedReader {
  return async ({ shared }) => new Map([...(await shared(thread))].flatMap(([id, { last }]) => (last ? [[id, last.occurredAt]] : [])));
}
