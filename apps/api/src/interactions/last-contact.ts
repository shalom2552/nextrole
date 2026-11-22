import { and, eq, inArray, lte, max, sql } from "drizzle-orm";
import { inBatches } from "../db/batches.js";
import type { ComputedReader } from "../entities/registration.js";
import type { EntityTables } from "../entities/table.js";

export function lastContact(interactions: () => EntityTables, key: string): ComputedReader {
  return async (db, ids) => {
    const { table, relationLink } = interactions();
    const link = relationLink(key);
    const occurredAt = table.occurredAt;
    if (!occurredAt) throw new Error("interactions have no occurredAt column");
    const rows = await inBatches(ids, 1, (batch) =>
      db
        .select({ id: link.targetId, at: max(occurredAt) })
        .from(link)
        .innerJoin(table, eq(table.id, link.recordId))
        .where(and(inArray(link.targetId, batch), lte(occurredAt, sql`now()`)))
        .groupBy(link.targetId),
    );
    return new Map(rows.map((row) => [row.id, row.at]));
  };
}
