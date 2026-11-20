import { getTableColumns } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";

// Postgres refuses more than 65,535 parameters in a statement; the reserve is for the rest of the statement.
const maxParameters = 65_535;
const reserve = 1_000;

// Slices keep item order, so rows sorted for locking still lock in that order.
export async function inBatches<T, R = never>(
  items: readonly T[],
  parametersEach: number,
  // biome-ignore lint/suspicious/noConfusingVoidType: a read returns its rows, a write returns nothing.
  run: (batch: T[]) => Promise<readonly R[] | void>,
  most = Number.POSITIVE_INFINITY,
): Promise<R[]> {
  const size = Math.max(1, Math.min(most, Math.floor((maxParameters - reserve) / parametersEach)));
  const results: R[] = [];
  for (let start = 0; start < items.length; start += size) {
    for (const result of (await run(items.slice(start, start + size))) ?? []) results.push(result);
  }
  return results;
}

export const rowParameters = (table: PgTable) => Object.keys(getTableColumns(table)).length;
