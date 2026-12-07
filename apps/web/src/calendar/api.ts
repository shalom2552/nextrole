import {
  blockType,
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
import { useUndoableMutation } from "../undo/undo";

const weekFresh = 60_000;

const datedRoot = [...entitiesKey, "dated"];

export const datedKey = (range: DatedRange) => [...datedRoot, range.from, range.to, range.timeZone];

export function useDated(range: DatedRange) {
  return useQuery({ queryKey: datedKey(range), queryFn: () => apiRequest<DatedAnswer>(datedQuery(range)), staleTime: weekFresh });
}

const blocksPath = `/api/entities/${blockType.slug}`;

const blockWriteKey = ["block-writes"];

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

async function beforeWrite(queryClient: QueryClient) {
  await queryClient.cancelQueries({ queryKey: datedRoot });
  return queryClient.getQueriesData<DatedAnswer>({ queryKey: datedRoot });
}

function afterFailure(queryClient: QueryClient, kept: readonly [QueryKey, DatedAnswer | undefined][]) {
  for (const [key, answer] of kept) queryClient.setQueryData(key, answer);
  if (queryClient.isMutating({ mutationKey: blockWriteKey }) === 0) void queryClient.invalidateQueries({ queryKey: entitiesKey });
}

export interface BlockWrites {
  create: (values: EntityValues) => Promise<EntityRecord>;
  save: (id: string, values: EntityValues, base: EntityValues) => Promise<void>;
  remove: (id: string, name: string) => void;
}

export function useBlockWrites(): BlockWrites {
  const queryClient = useQueryClient();
  const settled = useCallback(() => (queryClient.isMutating({ mutationKey: blockWriteKey }) > 1 ? [] : [entitiesKey]), [queryClient]);
  const written = (client: QueryClient, record: EntityRecord, values?: EntityValues) => {
    cacheRecord(client, blockType, record, values);
    putBlock(client, record.id, record.values);
  };
  const { mutateAsync: post } = useUndoableMutation({
    mutationKey: blockWriteKey,
    mutationFn: (values: EntityValues) => apiRequest<Written<EntityRecord>>(blocksPath, { method: "POST", body: values }),
    toastLabel: () => null,
    cache: (client, record) => written(client, record),
    refetch: settled,
  });
  const { mutateAsync: patch } = useUndoableMutation({
    mutationKey: blockWriteKey,
    mutationFn: ({ id, values }: { id: string; values: EntityValues }) => apiRequest<Written<EntityRecord>>(`${blocksPath}/${id}`, { method: "PATCH", body: values }),
    toastLabel: () => null,
    cache: (client, record, { values }) => written(client, record, values),
    refetch: settled,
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

  return useMemo<BlockWrites>(
    () => ({
      create: (values) => post(values).then((answer) => answer.data),
      save: async (id, values, base) => {
        const kept = await beforeWrite(queryClient);
        putBlock(queryClient, id, { ...base, ...values });
        try {
          await patch({ id, values });
        } catch (error) {
          afterFailure(queryClient, kept);
          throw error;
        }
      },
      remove: (id, name) => {
        void beforeWrite(queryClient).then((kept) => {
          putBlock(queryClient, id, null);
          erase({ id, name }).catch(() => afterFailure(queryClient, kept));
        });
      },
    }),
    [queryClient, post, patch, erase],
  );
}
