import { is, SQL, sql } from "drizzle-orm";
import { getTableConfig, type PgColumn, type PgTable } from "drizzle-orm/pg-core";
import { inIdOrder } from "./lock-order.js";
import type { JournalDb } from "../journal/journal.js";

type Executor = Pick<JournalDb, "execute">;

export interface References {
  count: (db: Executor, table: PgTable, id: string) => Promise<number>;
  // Points every reference at `to`. A record that already holds `to` where a unique key forbids two
  // links loses its link to `from` instead.
  move: (db: Executor, table: PgTable, from: string, to: string) => Promise<void>;
  // True when every reference may be left empty; a required column (or a link row) cannot be cleared.
  clearable: (target: PgTable) => boolean;
  clear: (db: Executor, table: PgTable, id: string) => Promise<void>;
}

interface Reference {
  table: string;
  column: string;
  nullable: boolean;
  uniqueWith: string[][];
}

// Partial unique indexes and expression indexes are not modeled: a conflict there fails the move.
function uniqueKeys(table: PgTable): string[][] {
  const config = getTableConfig(table);
  const indexKeys = config.indexes
    .filter((index) => index.config.unique && !index.config.where)
    .map((index) => index.config.columns)
    .filter((columns) => columns.every((column) => !is(column, SQL)))
    .map((columns) => columns.map((column) => (column as { name: string }).name));
  return [
    ...indexKeys,
    ...config.uniqueConstraints.map((constraint) => constraint.columns.map((column) => column.name)),
    ...config.primaryKeys.map((key) => key.columns.map((column) => column.name)),
    ...config.columns.filter((column) => column.isUnique || column.primary).map((column) => [column.name]),
  ];
}

function referencesTo(tables: readonly PgTable[], target: PgTable, ignore: ReadonlySet<PgColumn>): Reference[] {
  return tables.flatMap((table) => {
    const config = getTableConfig(table);
    const keys = uniqueKeys(table);
    return config.foreignKeys
      .map((foreignKey) => foreignKey.reference())
      .filter((reference) => reference.foreignTable === target && reference.columns.length === 1 && !ignore.has(reference.columns[0] as PgColumn))
      .map((reference) => {
        const column = (reference.columns[0] as PgColumn).name;
        return {
          table: config.name,
          column,
          nullable: !(reference.columns[0] as PgColumn).notNull,
          uniqueWith: keys.filter((key) => key.includes(column)).map((key) => key.filter((name) => name !== column)),
        };
      });
  });
}

// A row of `table` whose `going` column also holds `id` goes with the delete, so it is not one the record is removed from.
export function staying(going: readonly PgColumn[], table: string, id: string): SQL {
  return sql.join(
    going.filter((column) => getTableConfig(column.table).name === table).map((column) => sql` AND ${sql.identifier(column.name)} IS DISTINCT FROM ${id}`),
  );
}

// An `ignore` column's rows are left out: a delete takes them with it (an Organization's Applications), so the caller
// counts them apart instead of as rows the record is removed from.
export function createReferences(tables: readonly PgTable[], ignore: readonly PgColumn[] = []): References {
  const ignored = new Set(ignore);
  const cache = new Map<PgTable, Reference[]>();
  const references = (target: PgTable) => {
    let found = cache.get(target);
    if (!found) {
      found = referencesTo(tables, target, ignored);
      cache.set(target, found);
    }
    return found;
  };

  return {
    clearable: (target) => references(target).every((reference) => reference.nullable),

    async clear(db, target, id) {
      for (const reference of references(target)) {
        const table = sql.identifier(reference.table);
        const column = sql.identifier(reference.column);
        await db.execute(sql`UPDATE ${table} SET ${column} = NULL WHERE ${inIdOrder(table, sql`${column} = ${id}`)}`);
      }
    },

    async count(db, target, id) {
      let total = 0;
      for (const reference of references(target)) {
        const result = await db.execute<{ count: number }>(
          sql`SELECT count(*)::int AS count FROM ${sql.identifier(reference.table)} WHERE ${sql.identifier(reference.column)} = ${id}${staying(ignore, reference.table, id)}`,
        );
        total += result.rows[0]?.count ?? 0;
      }
      return total;
    },

    async move(db, target, from, to) {
      for (const reference of references(target)) {
        const table = sql.identifier(reference.table);
        const column = sql.identifier(reference.column);
        for (const others of reference.uniqueWith) {
          const sameKey = others.map((name) => sql` AND kept.${sql.identifier(name)} = moved.${sql.identifier(name)}`);
          const duplicate = sql`moved.${column} = ${from} AND EXISTS (SELECT 1 FROM ${table} AS kept WHERE kept.${column} = ${to}${sql.join(sameKey)})`;
          await db.execute(sql`DELETE FROM ${table} WHERE ${inIdOrder(sql`${table} AS moved`, duplicate, "update")}`);
        }
        await db.execute(sql`UPDATE ${table} SET ${column} = ${to} WHERE ${inIdOrder(table, sql`${column} = ${from}`)}`);
      }
    },
  };
}
