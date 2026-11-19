import { and, eq, getTableColumns, inArray, is, SQL, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { JournalTx } from "../journal/journal.js";
import { inBatches } from "./batches.js";
import { compareKeys, inIdOrder } from "./lock-order.js";

type Table = PgTable & { id: PgColumn };

// Writes `values` (column values or SQL on the row) and bumps updatedAt, but only where one of them differs from the
// row: an edit that changes nothing writes nothing, so it keeps updatedAt and the journal records no change. The
// comparison runs in the UPDATE, on the row as locked. True when the row was written; false when it was unchanged
// or is gone.
export async function updateChanged(tx: JournalTx, table: Table, id: string, values: Readonly<Record<string, unknown>>): Promise<boolean> {
  return (await writeChanged(tx, table, eq(table.id, id), values)).length > 0;
}

// Locks every row of `ids` in id order, changed or not, since several rows of one table always lock in id order; a
// caller that then reads the unchanged ones takes no new lock.
export async function updateChangedMany(tx: JournalTx, table: Table, ids: readonly string[], values: Readonly<Record<string, unknown>>): Promise<string[]> {
  return inBatches(ids.toSorted(compareKeys), 1, (batch) => writeChanged(tx, table, inIdOrder(table, inArray(table.id, batch)), values));
}

async function writeChanged(tx: JournalTx, table: Table, where: SQL, values: Readonly<Record<string, unknown>>): Promise<string[]> {
  const columns: Record<string, PgColumn | undefined> = getTableColumns(table);
  const entries = Object.entries(values).filter(([, value]) => value !== undefined);
  // Callers build their keys at runtime (an entity type's fields), so typecheck cannot catch one with no column, and
  // `.set()` would drop it silently while the comparison read it as a change.
  const unknown = entries.find(([key]) => columns[key] === undefined);
  if (unknown) throw new Error(`${unknown[0]} is not a column of the table`);
  if (entries.length === 0) return [];
  const current = entries.map(([key]) => sql`${columns[key]}`);
  const next = entries.map(([key, value]) => (is(value, SQL) ? value : sql.param(value, columns[key])));
  const differs = sql`(${sql.join(current, sql`, `)}) IS DISTINCT FROM (${sql.join(next, sql`, `)})`;
  const written = await tx
    .update(table)
    // The keys were checked against the columns above; Drizzle cannot type a table known only at runtime.
    .set({ ...Object.fromEntries(entries), updatedAt: sql`now()` } as never)
    .where(and(where, differs))
    .returning({ id: table.id });
  return written.map((row) => row.id as string);
}
