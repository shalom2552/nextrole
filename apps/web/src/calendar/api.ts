import {
  type BlockTimes,
  blockType,
  blockValues,
  copy,
  type DatedAnswer,
  type DatedItem,
  type DatedRange,
  datedFieldsOf,
  datedItemsOf,
  datedQuery,
  type EntityRecord,
  type EntityValues,
  entityTitle,
  resolveEntityType,
  type Written,
} from "@nextrole/shared";
import { type QueryClient, type QueryKey, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { apiRequest } from "../api/client";
import { entitiesKey } from "../api/keys";
import { focusMainColumnIfLost } from "../components/page-scroller";
import { cacheRecord, recordKey } from "../entities/api";
import { showErrorToast, useUndoableMutation } from "../undo/undo";

const weekFresh = 60_000;

const datedRoot = [...entitiesKey, "dated"];

export const datedKey = (range: DatedRange) => [...datedRoot, range.from, range.to, range.timeZone];

export function useDated(range: DatedRange) {
  return useQuery({ queryKey: datedKey(range), queryFn: () => apiRequest<DatedAnswer>(datedQuery(range)), staleTime: weekFresh });
}

const blocksPath = `/api/entities/${blockType.slug}`;

const blockFields = datedFieldsOf(resolveEntityType(blockType, []));

function itemsOf(id: string, values: EntityValues, key: QueryKey): DatedItem[] {
  const [from = "", to = "", timeZone = ""] = key.slice(datedRoot.length).map(String);
  const title = entityTitle(blockType, { values });
  return datedItemsOf(blockFields, { id, values }, { from, to, timeZone }).map((item) => ({ ...item, title }));
}

function putBlock(queryClient: QueryClient, id: string, values: EntityValues | null) {
  for (const [key, answer] of queryClient.getQueriesData<DatedAnswer>({ queryKey: datedRoot })) {
    if (!answer) continue;
    const kept = answer.items.filter((item) => item.type !== blockType.slug || item.id !== id);
    queryClient.setQueryData<DatedAnswer>(key, { ...answer, items: values ? [...kept, ...itemsOf(id, values, key)] : kept });
  }
}

type Kept = readonly [QueryKey, DatedAnswer | undefined][];

const isBlock = (id: string) => (item: DatedItem) => item.type === blockType.slug && item.id === id;

function putBack(queryClient: QueryClient, id: string, kept: Kept) {
  for (const [key, was] of kept) {
    const now = queryClient.getQueryData<DatedAnswer>(key);
    if (!now || !was) continue;
    queryClient.setQueryData<DatedAnswer>(key, { ...now, items: [...now.items.filter((item) => !isBlock(id)(item)), ...was.items.filter(isBlock(id))] });
  }
}

async function beforeWrite(queryClient: QueryClient): Promise<Kept> {
  await queryClient.cancelQueries({ queryKey: datedRoot });
  return queryClient.getQueriesData<DatedAnswer>({ queryKey: datedRoot });
}

interface Busy {
  count: number;
  missed: QueryKey | null;
}

const busyOf = new WeakMap<QueryClient, Busy>();

function busy(queryClient: QueryClient): Busy {
  const known = busyOf.get(queryClient);
  if (known) return known;
  const fresh: Busy = { count: 0, missed: null };
  busyOf.set(queryClient, fresh);
  return fresh;
}

function miss(state: Busy, key: QueryKey) {
  state.missed = state.missed === entitiesKey || key === entitiesKey ? entitiesKey : datedRoot;
}

function holding(queryClient: QueryClient): () => void {
  const state = busy(queryClient);
  state.count += 1;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    state.count -= 1;
    const missed = state.missed;
    if (state.count > 0 || !missed) return;
    state.missed = null;
    void queryClient.invalidateQueries({ queryKey: missed });
  };
}

export interface BlockWrites {
  create: (values: EntityValues) => Promise<EntityRecord>;
  save: (id: string, values: EntityValues, base: EntityValues) => Promise<void>;
  place: (item: DatedItem, times: BlockTimes) => void;
  pause: () => () => void;
  remove: (id: string, name: string) => void;
}

export function useBlockWrites(): BlockWrites {
  const queryClient = useQueryClient();
  const settled = useCallback(
    (key: QueryKey) => () => {
      const state = busy(queryClient);
      miss(state, key);
      if (state.count > 1) return [];
      const keys = [state.missed ?? key];
      state.missed = null;
      return keys;
    },
    [queryClient],
  );
  const written = (client: QueryClient, record: EntityRecord, values?: EntityValues) => {
    cacheRecord(client, blockType, record, values);
    putBlock(client, record.id, record.values);
  };
  const { mutateAsync: post } = useUndoableMutation({
    mutationFn: (values: EntityValues) => apiRequest<Written<EntityRecord>>(blocksPath, { method: "POST", body: values }),
    toastLabel: () => null,
    cache: (client, record) => written(client, record),
    refetch: settled(entitiesKey),
  });
  const { mutateAsync: patch } = useUndoableMutation({
    mutationFn: ({ id, values }: { id: string; values: EntityValues }) => apiRequest<Written<EntityRecord>>(`${blocksPath}/${id}`, { method: "PATCH", body: values }),
    toastLabel: () => null,
    cache: (client, record, { values }) => written(client, record, values),
    refetch: settled(datedRoot),
  });
  const { mutateAsync: erase } = useUndoableMutation({
    mutationFn: ({ id }: { id: string; name: string }) => apiRequest<Written<EntityRecord>>(`${blocksPath}/${id}`, { method: "DELETE" }),
    undoable: true,
    errorToast: ({ name }) => copy.records.delete.error(name),
    cache: (client, record) => {
      putBlock(client, record.id, null);
      client.removeQueries({ queryKey: recordKey(blockType, record.id), exact: true });
    },
    onSuccess: focusMainColumnIfLost,
    refetch: [entitiesKey],
  });

  return useMemo<BlockWrites>(() => {
    const save = async (id: string, values: EntityValues, base: EntityValues) => {
      const release = holding(queryClient);
      try {
        const kept = await beforeWrite(queryClient);
        putBlock(queryClient, id, { ...base, ...values });
        try {
          await patch({ id, values });
        } catch (error) {
          putBack(queryClient, id, kept);
          miss(busy(queryClient), datedRoot);
          throw error;
        }
      } finally {
        release();
      }
    };
    return {
      create: async (values) => {
        const release = holding(queryClient);
        try {
          return (await post(values)).data;
        } finally {
          release();
        }
      },
      save,
      place: (item, times) => {
        if (!item.at || !item.end) return;
        const moved = Date.parse(times.start) !== Date.parse(item.at);
        const values = moved ? blockValues(times) : { end: times.end };
        save(item.id, values, { name: item.title, color: item.color, ...blockValues({ start: item.at, end: item.end }) }).catch((error: unknown) =>
          showErrorToast(error, moved ? copy.records.blocks.moveError(item.title) : copy.records.blocks.timeError(item.title)),
        );
      },
      pause: () => holding(queryClient),
      remove: (id, name) => {
        void beforeWrite(queryClient).then((kept) => {
          putBlock(queryClient, id, null);
          erase({ id, name }).catch(() => {
            putBack(queryClient, id, kept);
            void queryClient.invalidateQueries({ queryKey: entitiesKey });
          });
        });
      },
    };
  }, [queryClient, post, patch, erase]);
}
