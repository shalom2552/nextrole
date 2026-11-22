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
