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

const storedOf = (table: PgTable) => getTableConfig(table).columns.filter((column) => !column.generated);

const columnList = (names: readonly string[]): SQL => sql.join(names.map((name) => sql.identifier(name)), sql`, `);

export function storedColumns(table: PgTable) {
  const stored = storedOf(table);
  return {
    insertable: columnList(stored.map((column) => column.name)),
    updatable: columnList(stored.filter((column) => column.generatedIdentity?.type !== "always").map((column) => column.name)),
  };
}

export interface Executor {
  execute: (query: SQL) => Promise<unknown>;
}

async function insertColumns(tx: Executor, table: PgTable, columns: SQL, states: readonly unknown[], most?: number): Promise<void> {
  const name = sql.identifier(getTableConfig(table).name);
  await inBatches(
    states,
    1,
    async (batch) => {
      await tx.execute(
        sql`INSERT INTO ${name} (${columns}) OVERRIDING SYSTEM VALUE SELECT ${columns} FROM jsonb_populate_recordset(NULL::${name}, ${JSON.stringify(batch)}::jsonb)`,
      );
    },
    most,
  );
}

export function insertStates(tx: Executor, table: PgTable, states: readonly unknown[], most?: number): Promise<void> {
  return insertColumns(tx, table, storedColumns(table).insertable, states, most);
}

export async function insertCarried(tx: Executor, table: PgTable, rows: readonly Readonly<Record<string, unknown>>[], most?: number): Promise<void> {
  const stored = storedOf(table).map((column) => column.name);
  const byColumns = new Map<string, { columns: string[]; rows: (typeof rows)[number][] }>();
  for (const row of rows) {
    const columns = stored.filter((column) => Object.hasOwn(row, column));
    const key = columns.join(" ");
    const group = byColumns.get(key);
    if (group) group.rows.push(row);
    else byColumns.set(key, { columns, rows: [row] });
  }
  for (const { columns, rows: carried } of byColumns.values()) await insertColumns(tx, table, columnList(columns), carried, most);
}
