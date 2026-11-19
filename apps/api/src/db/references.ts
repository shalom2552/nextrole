import { is, SQL, type SQLWrapper, sql } from "drizzle-orm";
import { getTableConfig, type PgColumn, type PgTable } from "drizzle-orm/pg-core";
import { inIdOrder } from "./lock-order.js";
import type { JournalDb } from "../journal/journal.js";

type Executor = Pick<JournalDb, "execute">;

export interface References {
  // Rows pointing at any of `ids`. `of` judges an owned row by its record's table, as the row counts as that record.
  count: (db: Executor, table: PgTable, ids: readonly string[], of?: (table: string) => boolean) => Promise<number>;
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
  owner?: Owner;
}

interface Owner {
  column: string;
  table: string;
}

function ownerOf(table: PgTable, owned: ReadonlySet<PgColumn>): Owner | undefined {
  const reference = getTableConfig(table)
    .foreignKeys.map((foreignKey) => foreignKey.reference())
    .find((candidate) => candidate.columns.length === 1 && owned.has(candidate.columns[0] as PgColumn));
  if (!reference) return undefined;
  return { column: (reference.columns[0] as PgColumn).name, table: getTableConfig(reference.foreignTable).name };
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

// Rows that belong to a record come last, so a move locks the records before their rows, as a record's delete does.
function referencesTo(tables: readonly PgTable[], target: PgTable, ignore: ReadonlySet<PgColumn>, owned: ReadonlySet<PgColumn>): Reference[] {
  const found = tables.flatMap((table) => {
    const config = getTableConfig(table);
    const keys = uniqueKeys(table);
    const owner = ownerOf(table, owned);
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
          ...(owner && { owner }),
        };
      });
  });
  return [...found.filter((reference) => !reference.owner), ...found.filter((reference) => reference.owner)];
}

export const idList = (ids: readonly string[]): SQL =>
  sql.join(
    ids.map((id) => sql`${id}`),
    sql`, `,
  );

export const anyOf = (ids: readonly string[]): SQL => sql`(${idList(ids)})`;

// A row of `table` whose `going` column also holds one of `ids` goes with the delete, so it is not one the records are
// removed from.
export function staying(going: readonly PgColumn[], table: string, ids: readonly string[]): SQL {
  return sql.join(
    going
      .filter((column) => getTableConfig(column.table).name === table)
      .map((column) => sql` AND (${sql.identifier(column.name)} IS NULL OR ${sql.identifier(column.name)} NOT IN ${anyOf(ids)})`),
  );
}

function countOwners(owner: Owner, all: readonly Reference[], table: SQLWrapper, where: SQL, ids: readonly string[]): SQL {
  const ownerColumn = sql`${table}.${sql.identifier(owner.column)}`;
  const holding = all.filter((reference) => !reference.owner && reference.table === owner.table);
  const records = sql.identifier(owner.table);
  const counted = holding.length
    ? sql` AND NOT EXISTS (SELECT 1 FROM ${records} WHERE ${records}.id = ${ownerColumn} AND (${sql.join(
        holding.map((reference) => sql`${records}.${sql.identifier(reference.column)} IN ${anyOf(ids)}`),
        sql` OR `,
      )}))`
    : sql``;
  return sql`SELECT count(DISTINCT ${ownerColumn})::int AS count FROM ${table} WHERE ${where}${counted}`;
}

// An `ignore` column's rows are left out: a delete takes them with it (an Organization's Applications), so the caller
// counts them apart instead of as rows the record is removed from. An `owned` column names the record each row of its
// table belongs to (an Application's Stage history): those rows count as their records, each once, and not again when
// the record holds the target itself.
export function createReferences(tables: readonly PgTable[], ignore: readonly PgColumn[] = [], owned: readonly PgColumn[] = []): References {
  const ignored = new Set(ignore);
  const ownedColumns = new Set(owned);
  const cache = new Map<PgTable, Reference[]>();
  const references = (target: PgTable) => {
    let found = cache.get(target);
    if (!found) {
      found = referencesTo(tables, target, ignored, ownedColumns);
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

    async count(db, target, ids, of = () => true) {
      const all = references(target);
      let total = 0;
      for (const reference of all.filter((candidate) => of(candidate.owner?.table ?? candidate.table))) {
        const table = sql.identifier(reference.table);
        const where = sql`${table}.${sql.identifier(reference.column)} IN ${anyOf(ids)}${staying(ignore, reference.table, ids)}`;
        const result = await db.execute<{ count: number }>(
          reference.owner ? countOwners(reference.owner, all, table, where, ids) : sql`SELECT count(*)::int AS count FROM ${table} WHERE ${where}`,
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
