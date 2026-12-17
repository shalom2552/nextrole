import { type EntityType, type EntityValues, seriesShapeOf } from "@nextrole/shared";
import { getTableColumns, inArray, sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";
import { inBatches } from "../db/batches.js";
import { compareKeys, inIdOrder } from "../db/lock-order.js";
import { kindPart, type Row } from "../entities/kinds.js";
import type { EntityStore } from "../entities/store.js";
import type { JournalTx } from "../journal/journal.js";

type PartTable = PgTable & { id: PgColumn };

export interface PartUpdate {
  id: string;
  values: EntityValues;
}

export async function updatePartRows(tx: JournalTx, store: EntityStore, table: PartTable, type: EntityType, updates: readonly PartUpdate[]) {
  if (updates.length === 0) return;
  const { start, end } = seriesShapeOf(type);
  const timeFields = end ? [start, end] : [start];
  const timeKeys = new Set(timeFields.map((field) => field.key));
  const columns = getTableColumns(table) as Record<string, PgColumn | undefined>;

  const uniform = new Map<string, { values: EntityValues; ids: string[] }>();
  const timed = new Map<string, { keys: string[]; rows: { id: string; values: Row }[] }>();

  for (const { id, values } of updates) {
    const rest: EntityValues = {};
    const timeValues: Row = {};
    for (const [key, value] of Object.entries(values)) {
      if (!timeKeys.has(key)) rest[key] = value;
    }
    if (Object.keys(rest).length > 0) {
      const signature = JSON.stringify(rest);
      const group = uniform.get(signature);
      if (group) group.ids.push(id);
      else uniform.set(signature, { values: rest, ids: [id] });
    }
    for (const field of timeFields) {
      if (Object.hasOwn(values, field.key)) Object.assign(timeValues, kindPart(field).write(field, values[field.key]));
    }
    const keys = Object.keys(timeValues).toSorted();
    if (keys.length > 0) {
      const signature = keys.join(",");
      const group = timed.get(signature);
      if (group) group.rows.push({ id, values: timeValues });
      else timed.set(signature, { keys, rows: [{ id, values: timeValues }] });
    }
  }

  for (const { values, ids } of uniform.values()) await store.updateMany(tx, ids, values);

  for (const { keys, rows } of timed.values()) {
    const cols = keys.map((key) => {
      const col = columns[key];
      if (!col) throw new Error(`${key} is not a column of the table`);
      return { key, col };
    });
    const sorted = rows.toSorted((a, b) => compareKeys(a.id, b.id));
    await inBatches(sorted, cols.length + 2, async (batch) => {
      const tuples = batch.map((row) => {
        const items = [
          sql`CAST(${sql.param(row.id, table.id)} AS ${sql.raw(table.id.getSQLType())})`,
          ...cols.map(({ key, col }) => sql`CAST(${sql.param(row.values[key], col)} AS ${sql.raw(col.getSQLType())})`),
        ];
        return sql`(${sql.join(items, sql`, `)})`;
      });
      const aliases = [sql.identifier("row_id"), ...cols.map(({ col }) => sql.identifier(col.name))];
      const sets = [...cols.map(({ col }) => sql`${sql.identifier(col.name)} = v.${sql.identifier(col.name)}`), sql`updated_at = now()`];
      const current = cols.map(({ col }) => sql`${col}`);
      const next = cols.map(({ col }) => sql`v.${sql.identifier(col.name)}`);
      const ids = batch.map((row) => row.id);
      await tx.execute(
        sql`UPDATE ${table} SET ${sql.join(sets, sql`, `)} FROM (VALUES ${sql.join(tuples, sql`, `)}) AS v(${sql.join(aliases, sql`, `)}) WHERE ${table.id} = v.${sql.identifier("row_id")} AND ${inIdOrder(table, inArray(table.id, ids))} AND (${sql.join(current, sql`, `)}) IS DISTINCT FROM (${sql.join(next, sql`, `)})`,
      );
    });
  }
}
