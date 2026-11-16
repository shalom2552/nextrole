import { type SQL, type SQLWrapper, sql } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";

// Where a row lock comes in the lock order every write follows (docs/agents/development.md "Lock order"); lower comes
// first. `held` is a key share on a row the write points at, as opposed to the row it writes: the records relation
// values name come before the records' own rows. Within one rank, locks go by table name, then id.
export type LockRank = (tableName: string, held: boolean) => number;

// Code unit order, which is Postgres's order for uuids and ASCII slugs, so rows sorted here lock as `ORDER BY` would.
export const compareKeys = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export interface LockTiers {
  definitions: PgTable;
  userLists: PgTable;
  palette: PgTable;
  options: readonly PgTable[];
  records: readonly PgTable[];
}

export function lockOrder({ definitions, userLists, palette, options, records }: LockTiers): LockRank {
  const names = (tables: readonly PgTable[]) => new Set(tables.map((table) => getTableConfig(table).name));
  const tiers = [names([definitions]), names([userLists]), names([palette]), names(options)];
  const recordNames = names(records);
  return (tableName, held) => {
    const tier = tiers.findIndex((tables) => tables.has(tableName));
    if (tier !== -1) return tier;
    if (recordNames.has(tableName)) return tiers.length + (held ? 0 : 1);
    return tiers.length + 2;
  };
}

// The rows of `from` that match `where`, locked in id order first. Several rows of one table lock in id order in every
// write, and a bare UPDATE or DELETE locks them in the order it scans, which the table's storage decides. `update` for
// a delete; an update that leaves keys alone takes the lighter lock, which a key share on the row does not block.
export function inIdOrder(from: SQLWrapper, where: SQL, strength: "no key update" | "update" = "no key update"): SQL {
  return sql`id IN (SELECT id FROM ${from} WHERE ${where} ORDER BY id FOR ${sql.raw(strength.toUpperCase())})`;
}
