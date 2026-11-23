import type { QueryClient, QueryKey } from "@tanstack/react-query";

type Row = { id: string };

export function putRow<T extends Row>(queryClient: QueryClient, queryKey: QueryKey, row: T, order?: (a: T, b: T) => number) {
  queryClient.setQueriesData<T[]>({ queryKey }, (rows) => {
    if (!rows) return rows;
    const next = rows.some((current) => current.id === row.id) ? rows.map((current) => (current.id === row.id ? row : current)) : [...rows, row];
    return order ? next.toSorted(order) : next;
  });
}

export function patchRow<T extends Row>(queryClient: QueryClient, queryKey: QueryKey, patch: Row & Partial<T>) {
  queryClient.setQueriesData<T[]>({ queryKey }, (rows) => rows?.map((row) => (row.id === patch.id ? { ...row, ...patch } : row)));
}

export function dropRow<T extends Row>(queryClient: QueryClient, queryKey: QueryKey, id: string) {
  queryClient.setQueriesData<T[]>({ queryKey }, (rows) => rows?.filter((row) => row.id !== id));
}

export const byTitle = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" });

type Valued = { values: Record<string, unknown> };

const isValued = (data: unknown): data is Valued => typeof data === "object" && data !== null && "values" in data && typeof data.values === "object";

function swapValue(value: unknown, swap: (id: string) => string | null | undefined): unknown {
  if (typeof value === "string") {
    const next = swap(value);
    return next === undefined ? value : next;
  }
  if (!Array.isArray(value) || !value.some((one) => typeof one === "string" && swap(one) !== undefined)) return value;
  const next = value.flatMap((one) => {
    const swapped = typeof one === "string" ? swap(one) : undefined;
    return swapped === undefined ? [one] : swapped === null ? [] : [swapped];
  });
  return [...new Set(next)];
}

function swapRecord<T extends Valued>(record: T, swap: (id: string) => string | null | undefined): T {
  let changed = false;
  const values = Object.fromEntries(
    Object.entries(record.values).map(([key, value]) => {
      const next = swapValue(value, swap);
      if (next !== value) changed = true;
      return [key, next];
    }),
  );
  return changed ? { ...record, values } : record;
}

export function swapOptionValues(queryClient: QueryClient, queryKey: QueryKey, replacements: Record<string, string>, cleared: readonly string[]) {
  if (Object.keys(replacements).length === 0 && cleared.length === 0) return;
  const swap = (id: string) => replacements[id] ?? (cleared.includes(id) ? null : undefined);
  queryClient.setQueriesData<unknown>({ queryKey }, (data: unknown) => {
    if (Array.isArray(data)) {
      const next = data.map((row) => (isValued(row) ? swapRecord(row, swap) : row));
      return next.some((row, index) => row !== data[index]) ? next : data;
    }
    return isValued(data) ? swapRecord(data, swap) : data;
  });
}
