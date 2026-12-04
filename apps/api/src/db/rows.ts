import { type SQL, sql } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";
import { inBatches } from "./batches.js";

export function foreignKeyRanks(tables: readonly PgTable[]): Map<string, number> {
  const ranks = new Map<string, number>();
  const rank = (table: PgTable, path: readonly PgTable[]): number => {
    const { name, foreignKeys } = getTableConfig(table);
    const known = ranks.get(name);
    if (known !== undefined) return known;
    if (path.includes(table)) throw new Error(`foreign key cycle through ${name}; its rows cannot be ordered`);
    const parents = foreignKeys
      .map((foreignKey) => foreignKey.reference().foreignTable)
      .filter((parent) => parent !== table && tables.includes(parent));
    const value = Math.max(-1, ...parents.map((parent) => rank(parent, [...path, table]))) + 1;
    ranks.set(name, value);
    return value;
  };
  for (const table of tables) rank(table, []);
  return ranks;
}

export function storedColumns(table: PgTable) {
  const stored = getTableConfig(table).columns.filter((column) => !column.generated);
  const list = (columns: typeof stored): SQL => sql.join(columns.map((column) => sql.identifier(column.name)), sql`, `);
  return {
    insertable: list(stored),
    updatable: list(stored.filter((column) => column.generatedIdentity?.type !== "always")),
  };
}

export interface Executor {
  execute: (query: SQL) => Promise<unknown>;
}

export async function insertStates(tx: Executor, table: PgTable, states: readonly unknown[], most?: number): Promise<void> {
  const name = sql.identifier(getTableConfig(table).name);
  const { insertable } = storedColumns(table);
  await inBatches(
    states,
    1,
    async (batch) => {
      await tx.execute(
        sql`INSERT INTO ${name} (${insertable}) OVERRIDING SYSTEM VALUE SELECT ${insertable} FROM jsonb_populate_recordset(NULL::${name}, ${JSON.stringify(batch)}::jsonb)`,
      );
    },
    most,
  );
}
