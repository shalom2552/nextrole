import { type SQL, type SQLWrapper, sql } from "drizzle-orm";
import { getTableConfig, type PgTable } from "drizzle-orm/pg-core";

export type LockRank = (tableName: string, held: boolean) => number;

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

export function inIdOrder(from: SQLWrapper, where: SQL, strength: "no key update" | "update" = "no key update"): SQL {
  return sql`id IN (SELECT id FROM ${from} WHERE ${where} ORDER BY id FOR ${sql.raw(strength.toUpperCase())})`;
}
