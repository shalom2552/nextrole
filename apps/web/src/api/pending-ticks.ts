import { notifyManager, type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useCallback, useSyncExternalStore } from "react";
import { durationOf } from "../settings/motion";

interface Pending {
  aims: ReadonlyMap<string, boolean>;
  listeners: Set<() => void>;
}

const stores = new WeakMap<QueryClient, Pending>();

function storeOf(queryClient: QueryClient): Pending {
  const found = stores.get(queryClient);
  if (found) return found;
  const made: Pending = { aims: new Map(), listeners: new Set() };
  stores.set(queryClient, made);
  return made;
}

export const tickKey = (type: string, id: string) => `${type}:${id}`;

export function aimTick(queryClient: QueryClient, key: string, aim: boolean | undefined) {
  const store = storeOf(queryClient);
  const aims = new Map(store.aims);
  if (aim === undefined) aims.delete(key);
  else aims.set(key, aim);
  store.aims = aims;
  notifyManager.schedule(() => {
    for (const listener of store.listeners) listener();
  });
}

export async function whileTicked<T>(queryClient: QueryClient, key: string, aim: boolean, rolls: boolean, send: () => Promise<T>): Promise<T> {
  aimTick(queryClient, key, aim);
  try {
    return await send();
  } finally {
    const release = () => aimTick(queryClient, key, undefined);
    if (rolls) window.setTimeout(release, durationOf(getComputedStyle(document.documentElement), "--duration-page"));
    else release();
  }
}

export const pendingTicks = (queryClient: QueryClient): ReadonlyMap<string, boolean> => storeOf(queryClient).aims;

export function usePendingTicks(): ReadonlyMap<string, boolean> {
  const store = storeOf(useQueryClient());
  const subscribe = useCallback(
    (listener: () => void) => {
      store.listeners.add(listener);
      return () => store.listeners.delete(listener);
    },
    [store],
  );
  return useSyncExternalStore(subscribe, () => store.aims);
}
