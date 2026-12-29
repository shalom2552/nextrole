import { and, eq, getTableColumns, inArray, is, SQL, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import type { JournalTx } from "../journal/journal.js";
import { inBatches } from "./batches.js";
import { compareKeys, inIdOrder } from "./lock-order.js";

type Table = PgTable & { id: PgColumn };
type Values = Readonly<Record<string, unknown>>;

export interface RowUpdate {
  id: string;
  values: Values;
}

export async function updateChanged(tx: JournalTx, table: Table, id: string, values: Values): Promise<boolean> {
  return (await writeChanged(tx, table, eq(table.id, id), values)).length > 0;
}

export async function updateChangedMany(tx: JournalTx, table: Table, ids: readonly string[], values: Values): Promise<string[]> {
  return inBatches(ids.toSorted(compareKeys), 1, (batch) => writeChanged(tx, table, inIdOrder(table, inArray(table.id, batch)), values));
}

export async function updateChangedRows(tx: JournalTx, table: Table, updates: readonly RowUpdate[]): Promise<string[]> {
  const byKeys = new Map<string, RowUpdate[]>();
  for (const update of updates) {
    const keys = Object.keys(update.values).toSorted().join();
    const rows = byKeys.get(keys);
    if (rows) rows.push(update);
    else byKeys.set(keys, [update]);
  }
  const written: string[] = [];
  for (const rows of byKeys.values()) {
    const columns = columnsOf(table, Object.keys(rows[0]?.values ?? {}));
    if (columns.length === 0) continue;
    await inBatches(
      rows.toSorted((a, b) => compareKeys(a.id, b.id)),
      columns.length + 2,
      async (batch) => {
        const { rows: changed } = await tx.execute<{ id: string }>(changedRows(table, columns, batch));
        written.push(...changed.map((row) => row.id));
      },
    );
  }
  return written;
}

type KeyedColumn = readonly [key: string, column: PgColumn];

function columnsOf(table: Table, keys: readonly string[]): KeyedColumn[] {
  const columns: Record<string, PgColumn | undefined> = getTableColumns(table);
  return keys.map((key) => {
    const column = columns[key];
    if (!column) throw new Error(`${key} is not a column of the table`);
    return [key, column];
  });
}

const listed = (parts: SQL[]) => sql.join(parts, sql`, `);

function changedRows(table: Table, columns: readonly KeyedColumn[], rows: readonly RowUpdate[]): SQL {
  const rowId = sql.identifier("row_id");
  const typed = (value: unknown, column: PgColumn) => sql`CAST(${sql.param(value, column)} AS ${sql.raw(column.getSQLType())})`;
  const sent = columns.map(([, { name }]) => sql`sent.${sql.identifier(name)}`);
  const tuples = rows.map(({ id, values }) => sql`(${listed([typed(id, table.id), ...columns.map(([key, column]) => typed(values[key], column))])})`);
  const sets = columns.map(([, { name }], at) => sql`${sql.identifier(name)} = ${sent[at]}`);
  const inOrder = inIdOrder(
    table,
    inArray(
      table.id,
      rows.map(({ id }) => id),
    ),
  );
  return sql`UPDATE ${table} SET ${listed([...sets, sql`updated_at = now()`])}
    FROM (VALUES ${listed(tuples)}) AS sent(${listed([sql`${rowId}`, ...columns.map(([, { name }]) => sql`${sql.identifier(name)}`)])})
    WHERE ${table.id} = sent.${rowId} AND ${inOrder} AND (${listed(columns.map(([, column]) => sql`${column}`))}) IS DISTINCT FROM (${listed(sent)})
    RETURNING ${table.id} AS id`;
}

async function writeChanged(tx: JournalTx, table: Table, where: SQL, values: Values): Promise<string[]> {
  const entries = Object.entries(values).filter(([, value]) => value !== undefined);
  const columns = columnsOf(
    table,
    entries.map(([key]) => key),
  );
  if (columns.length === 0) return [];
  const next = columns.map(([key, column]) => (is(values[key], SQL) ? values[key] : sql.param(values[key], column)));
  const differs = sql`(${listed(columns.map(([, column]) => sql`${column}`))}) IS DISTINCT FROM (${sql.join(next, sql`, `)})`;
  const written = await tx
    .update(table)
    .set({ ...Object.fromEntries(entries), updatedAt: sql`now()` } as never)
    .where(and(where, differs))
    .returning({ id: table.id });
  return written.map((row) => row.id as string);
}
