import { type NoticeState, recordKey, type WaitingCut, type WaitingRow, type WaitingRows } from "@nextrole/shared";
import { type QueryClient, useQueryClient } from "@tanstack/react-query";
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

const keyOf = (state: NoticeState, row: Pick<WaitingRow, "record">) => `${state}/${recordKey(row.record)}`;

function swap(queryClient: QueryClient, change: (keys: Set<string>) => void) {
  const store = storeOf(queryClient);
  const keys = new Set(store.keys);
  change(keys);
  store.keys = keys;
  for (const listener of store.listeners) listener();
}

export const leaveRow = (queryClient: QueryClient, state: NoticeState, row: WaitingRow) => swap(queryClient, (keys) => keys.add(keyOf(state, row)));

export const settleRow = (queryClient: QueryClient, state: NoticeState, row: WaitingRow) => swap(queryClient, (keys) => keys.delete(keyOf(state, row)));

function withoutLeaving(data: WaitingRows, keys: ReadonlySet<string>): WaitingRows {
  if (keys.size === 0) return data;
  const kept = <Row extends WaitingRow>(state: NoticeState, { rows, total }: WaitingCut<Row>): WaitingCut<Row> => {
    const left = rows.filter((row) => !keys.has(keyOf(state, row)));
    return { rows: left, total: total - (rows.length - left.length) };
  };
  const { followUpDue, waitingOnMe, quiet } = data.states;
  return { ...data, states: { followUpDue: kept("followUpDue", followUpDue), waitingOnMe: kept("waitingOnMe", waitingOnMe), quiet: kept("quiet", quiet) } };
}

export function useLeftOut(): (data: WaitingRows) => WaitingRows {
  const store = storeOf(useQueryClient());
  const subscribe = useCallback(
    (listener: () => void) => {
      store.listeners.add(listener);
      return () => store.listeners.delete(listener);
    },
    [store],
  );
  const keys = useSyncExternalStore(subscribe, () => store.keys);
  return useCallback((data: WaitingRows) => withoutLeaving(data, keys), [keys]);
}
