import { type QueryClient, type QueryKey, useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";

interface Leaving {
  keys: ReadonlySet<string>;
  listeners: Set<() => void>;
}

const stores = new WeakMap<QueryClient, Leaving>();

function storeOf(queryClient: QueryClient): Leaving {
  const found = stores.get(queryClient);
  if (found) return found;
  const made: Leaving = { keys: new Set(), listeners: new Set() };
  stores.set(queryClient, made);
  return made;
}

function swap(queryClient: QueryClient, change: (keys: Set<string>) => void) {
  const store = storeOf(queryClient);
  const keys = new Set(store.keys);
  change(keys);
  store.keys = keys;
  for (const listener of store.listeners) listener();
}

export const settleRow = (queryClient: QueryClient, key: string) => swap(queryClient, (keys) => keys.delete(key));

interface LeavingRow {
  key: string;
  read: QueryKey;
  leaves: boolean;
}

export async function leavingWrite<Answer>(queryClient: QueryClient, { key, read, leaves }: LeavingRow, write: () => Promise<Answer>): Promise<Answer> {
  if (leaves) swap(queryClient, (keys) => keys.add(key));
  try {
    return await write();
  } catch (error) {
    if (leaves) settleRow(queryClient, key);
    void queryClient.invalidateQueries({ queryKey: read });
    throw error;
  }
}

export function useLeftOut<Data>(leaveOut: (data: Data, keys: ReadonlySet<string>) => Data): (data: Data) => Data {
  const store = storeOf(useQueryClient());
  const subscribe = useCallback(
    (listener: () => void) => {
      store.listeners.add(listener);
      return () => store.listeners.delete(listener);
    },
    [store],
  );
  const keys = useSyncExternalStore(subscribe, () => store.keys);
  return useCallback((data: Data) => (keys.size === 0 ? data : leaveOut(data, keys)), [keys, leaveOut]);
}
