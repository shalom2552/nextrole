import type { QueryClient, QueryKey } from "@tanstack/react-query";

type Row = { id: string };

// Puts a write's answer in the lists under `queryKey` that are loaded: in place of the row with its id, else added, then
// in `order` when given (the api's own order, so it shows where the refetch would put it). A list not loaded is left
// to load when shown.
export function putRow<T extends Row>(queryClient: QueryClient, queryKey: QueryKey, row: T, order?: (a: T, b: T) => number) {
  queryClient.setQueriesData<T[]>({ queryKey }, (rows) => {
    if (!rows) return rows;
    const next = rows.some((current) => current.id === row.id) ? rows.map((current) => (current.id === row.id ? row : current)) : [...rows, row];
    return order ? next.toSorted(order) : next;
  });
}

// Merges a write's answer into the row with its id, in every loaded list under `queryKey`; rows keep what the answer
// does not carry.
export function patchRow<T extends Row>(queryClient: QueryClient, queryKey: QueryKey, patch: Row & Partial<T>) {
  queryClient.setQueriesData<T[]>({ queryKey }, (rows) => rows?.map((row) => (row.id === patch.id ? { ...row, ...patch } : row)));
}

export function dropRow<T extends Row>(queryClient: QueryClient, queryKey: QueryKey, id: string) {
  queryClient.setQueriesData<T[]>({ queryKey }, (rows) => rows?.filter((row) => row.id !== id));
}

export const byTitle = (a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: "base" });
