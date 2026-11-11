import { is, SQL, sql } from "drizzle-orm";
import { getTableConfig, type PgColumn, type PgTable } from "drizzle-orm/pg-core";
import type { JournalDb } from "../journal/journal.js";

type Executor = Pick<JournalDb, "execute">;

export interface OptionUsages {
  count: (db: Executor, list: PgTable, optionId: string) => Promise<number>;
  // Points every reference at `to`. A record that already holds `to` where a unique key forbids two
  // links loses its link to `from` instead.
  move: (db: Executor, list: PgTable, from: string, to: string) => Promise<void>;
}

interface Reference {
  table: string;
  column: string;
  // For each unique key the column is part of, the key's other columns.
  uniqueWith: string[][];
}

// Partial unique indexes and expression indexes are not modelled: a conflict there fails the move.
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

function referencesTo(tables: readonly PgTable[], list: PgTable): Reference[] {
  return tables.flatMap((table) => {
    const config = getTableConfig(table);
    const keys = uniqueKeys(table);
    return config.foreignKeys
      .map((foreignKey) => foreignKey.reference())
      .filter((reference) => reference.foreignTable === list && reference.columns.length === 1)
      .map((reference) => {
        const column = (reference.columns[0] as PgColumn).name;
        return {
          table: config.name,
          column,
          uniqueWith: keys.filter((key) => key.includes(column)).map((key) => key.filter((name) => name !== column)),
        };
      });
  });
}

export function createOptionUsages(tables: readonly PgTable[]): OptionUsages {
  const cache = new Map<PgTable, Reference[]>();
  const references = (list: PgTable) => {
    let found = cache.get(list);
    if (!found) {
      found = referencesTo(tables, list);
      cache.set(list, found);
    }
    return found;
  };

  return {
    async count(db, list, optionId) {
      let total = 0;
      for (const reference of references(list)) {
        const result = await db.execute<{ count: number }>(
          sql`SELECT count(*)::int AS count FROM ${sql.identifier(reference.table)} WHERE ${sql.identifier(reference.column)} = ${optionId}`,
        );
        total += result.rows[0]?.count ?? 0;
      }
      return total;
    },

    async move(db, list, from, to) {
      for (const reference of references(list)) {
        const table = sql.identifier(reference.table);
        const column = sql.identifier(reference.column);
        for (const others of reference.uniqueWith) {
          const sameKey = others.map((name) => sql` AND kept.${sql.identifier(name)} = moved.${sql.identifier(name)}`);
          await db.execute(
            sql`DELETE FROM ${table} AS moved WHERE moved.${column} = ${from}
                AND EXISTS (SELECT 1 FROM ${table} AS kept WHERE kept.${column} = ${to}${sql.join(sameKey)})`,
          );
        }
        await db.execute(sql`UPDATE ${table} SET ${column} = ${to} WHERE ${column} = ${from}`);
      }
    },
  };
}
