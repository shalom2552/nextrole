import type { ThreadInteraction } from "@nextrole/shared";
import { and, desc, eq, inArray, lte } from "drizzle-orm";
import type { PgColumn } from "drizzle-orm/pg-core";
import { inBatches } from "../db/batches.js";
import type { ComputedReader, SharedRead } from "../entities/registration.js";
import type { EntityTables } from "../entities/table.js";

export type Thread = SharedRead<ReadonlyMap<string, ThreadInteraction>>;

export function latestInteractions(interactions: () => EntityTables, key: string): Thread {
  return async (db, ids, now) => {
    const { table, relationLink } = interactions();
    const link = relationLink(key);
    const { occurredAt, direction } = table as typeof table & { occurredAt?: PgColumn; direction?: PgColumn };
    if (!occurredAt || !direction) throw new Error("interactions have no occurredAt or direction column");
    const rows = await inBatches(ids, 1, (batch) =>
      db
        .selectDistinctOn([link.targetId], { target: link.targetId, id: table.id, occurredAt, direction })
        .from(link)
        .innerJoin(table, eq(table.id, link.recordId))
        .where(and(inArray(link.targetId, batch), lte(occurredAt, now)))
        .orderBy(link.targetId, desc(occurredAt), desc(table.id)),
    );
    return new Map(
      rows.map((row) => [row.target as string, { id: row.id as string, occurredAt: (row.occurredAt as Date).toISOString(), direction: row.direction as ThreadInteraction["direction"] }]),
    );
  };
}

export function lastContact(thread: Thread): ComputedReader {
  return async ({ shared }) => new Map([...(await shared(thread))].map(([id, latest]) => [id, latest.occurredAt]));
}
