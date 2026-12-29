import { doneOf, type EntityRecord, type EntityType } from "@nextrole/shared";
import { notifyManager, type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo, useSyncExternalStore } from "react";
import { durationOf } from "../settings/motion";

interface Hold {
  aim: boolean;
}

interface Pending {
  holds: ReadonlyMap<string, readonly Hold[]>;
  aims: ReadonlyMap<string, boolean>;
  listeners: Set<() => void>;
}

const stores = new WeakMap<QueryClient, Pending>();

function storeOf(queryClient: QueryClient): Pending {
  const found = stores.get(queryClient);
  if (found) return found;
  const made: Pending = { holds: new Map(), aims: new Map(), listeners: new Set() };
  stores.set(queryClient, made);
  return made;
}

export const tickKey = (type: string, id: string) => `${type}:${id}`;

function change(store: Pending, edit: (holds: Map<string, readonly Hold[]>) => void) {
  const holds = new Map(store.holds);
  edit(holds);
  store.holds = holds;
  store.aims = new Map([...holds].flatMap(([key, held]) => (held.length > 0 ? [[key, (held.at(-1) as Hold).aim] as const] : [])));
  notifyManager.schedule(() => {
    for (const listener of store.listeners) listener();
  });
}

export function holdAim(queryClient: QueryClient, keys: readonly string[], aim: boolean): () => void {
  const store = storeOf(queryClient);
  const hold: Hold = { aim };
  change(store, (holds) => {
    for (const key of keys) holds.set(key, [...(holds.get(key) ?? []), hold]);
  });
  return () =>
    change(store, (holds) => {
      for (const key of keys) {
        const left = (holds.get(key) ?? []).filter((other) => other !== hold);
        if (left.length > 0) holds.set(key, left);
        else holds.delete(key);
      }
    });
}

const afterPageMotion = (release: () => void) => void window.setTimeout(release, durationOf(getComputedStyle(document.documentElement), "--duration-page"));

async function whileHeld<T>(queryClient: QueryClient, keys: readonly string[], aim: boolean, send: () => Promise<T>, settle: (release: () => void) => void): Promise<T> {
  const release = holdAim(queryClient, keys, aim);
  try {
    return await send();
  } finally {
    settle(release);
  }
}

export const whileAimed = <T>(queryClient: QueryClient, keys: readonly string[], aim: boolean, send: () => Promise<T>): Promise<T> => whileHeld(queryClient, keys, aim, send, (release) => release());

export const whileRolled = <T>(queryClient: QueryClient, keys: readonly string[], send: () => Promise<T>): Promise<T> => whileHeld(queryClient, keys, true, send, afterPageMotion);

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

export function useDoneRule(type: EntityType): ((record: EntityRecord) => boolean) | undefined {
  const aims = usePendingTicks();
  const { done, slug } = type;
  return useMemo(() => {
    const rule = doneOf(done);
    return rule && ((record) => aims.get(tickKey(slug, record.id)) ?? rule(record));
  }, [done, slug, aims]);
}
