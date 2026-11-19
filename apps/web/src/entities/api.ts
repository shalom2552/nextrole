import {
  type BulkSet,
  type EntityRecord,
  type EntityReferences,
  type EntityType,
  type EntityValues,
  entityTitle,
  entityTypeOf,
  type Written,
} from "@nextrole/shared";
import { type QueryClient, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { byTitle, dropRow, putRow } from "../api/cache";
import { apiRequest } from "../api/client";
import { useReadSinceMount } from "../api/query-client";
import { dropDraftCopies } from "../components/draft-copy";
import { customFieldsKey, entitiesKey } from "../api/keys";
import { useUndoableMutation } from "../undo/undo";

function typePath(type: EntityType): string {
  return `/api/entities/${type.slug}`;
}

function recordApiPath(type: EntityType, id: string): string {
  return `${typePath(type)}/${id}`;
}

const listKey = (type: EntityType) => [...entitiesKey, type.slug, "list"];

const recordKey = (type: EntityType, id: string) => [...entitiesKey, type.slug, id];

// What the copies kept of a record's values typed while the page was hidden start with (`InlineField` `copy`).
export const recordCopyPrefix = (type: EntityType, id: string) => `${type.slug}/${id}/`;

export function useEntityList(type: EntityType) {
  return useQuery({
    queryKey: listKey(type),
    queryFn: () => apiRequest<EntityRecord[]>(typePath(type)),
  });
}

export function useEntity(type: EntityType, id: string) {
  return useQuery({
    queryKey: recordKey(type, id),
    queryFn: () => apiRequest<EntityRecord>(recordApiPath(type, id)),
  });
}

// One result per record, in the order given; shares each record's cache with useEntity.
export function useEntities(records: readonly { type: EntityType; id: string }[]) {
  return useQueries({
    queries: records.map(({ type, id }) => ({ queryKey: recordKey(type, id), queryFn: () => apiRequest<EntityRecord>(recordApiPath(type, id)) })),
  });
}

// True once the server answered the record since its page opened, so what shows is no older than that.
export const useEntityReadSincePageOpened = (type: EntityType, id: string) => useReadSinceMount(recordKey(type, id));

// A write can reach records of other types (a delete cascades), so every entity query refetches. Field definitions carry
// each field's filled count, so they refetch too.
export const entityWrites = [entitiesKey, customFieldsKey];

// A custom field's filled count changes only with its values, and an update naming none writes no custom value. Read
// from the registry: a resolved type lists the custom fields among its own.
const updateWrites = (type: EntityType) => {
  const builtIn = new Set<string>(entityTypeOf(type.slug)?.fields.map((field) => field.key));
  return ({ values }: { values: EntityValues }) => (Object.keys(values).every((key) => builtIn.has(key)) ? [entitiesKey] : entityWrites);
};

// A record as written: the api answers a create or edit with the record as its GET reads it. Two edits of one record
// may answer out of order, so an edit's answer gives only the values it `sent`; the rest stay as cached, where a
// later edit's answer may already be.
export function cacheRecord(queryClient: QueryClient, type: EntityType, record: EntityRecord, sent?: EntityValues) {
  const onto = (cached: EntityRecord | undefined): EntityRecord => {
    if (!cached || !sent) return record;
    const values = { ...cached.values };
    for (const key of Object.keys(sent)) values[key] = record.values[key];
    return { ...record, values, related: { ...cached.related, ...record.related } };
  };
  queryClient.setQueryData<EntityRecord>(recordKey(type, record.id), onto);
  const row = queryClient.getQueryData<EntityRecord[]>(listKey(type))?.find((cached) => cached.id === record.id);
  putRow(queryClient, listKey(type), onto(row), (a, b) => byTitle(entityTitle(type, a), entityTitle(type, b)) || (a.id < b.id ? -1 : 1));
}

export function useCreateEntity(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (values: EntityValues) => apiRequest<Written<EntityRecord>>(typePath(type), { method: "POST", body: values }),
    cache: (queryClient, record) => cacheRecord(queryClient, type, record),
    refetch: entityWrites,
  });
}

export function useDuplicateEntity(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<EntityRecord>>(`${recordApiPath(type, id)}/duplicate`, { method: "POST", body: {} }),
    errorToast: "Couldn't duplicate it.",
    cache: (queryClient, record) => cacheRecord(queryClient, type, record),
    refetch: entityWrites,
  });
}

export function useUpdateEntity(type: EntityType) {
  return useUndoableMutation({
    mutationFn: ({ id, values }: { id: string; values: EntityValues }) =>
      apiRequest<Written<EntityRecord>>(recordApiPath(type, id), { method: "PATCH", body: values }),
    toastLabel: () => null,
    cache: (queryClient, record, { values }) => cacheRecord(queryClient, type, record, values),
    refetch: updateWrites(type),
  });
}

export function useBulkUpdateEntities(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (set: BulkSet) => apiRequest<Written<EntityRecord[]>>(typePath(type), { method: "PATCH", body: set }),
    undoable: true,
    cache: (queryClient, records, { values }) => {
      for (const record of records) cacheRecord(queryClient, type, record, values);
    },
    refetch: updateWrites(type),
  });
}

// A deleted record's own query goes too, so coming back to it loads it and finds it gone instead of showing it from cache.
function forgetRecord(queryClient: QueryClient, type: EntityType, id: string) {
  queryClient.removeQueries({ queryKey: recordKey(type, id), exact: true });
}

function dropDeleted(queryClient: QueryClient, type: EntityType, id: string) {
  dropRow(queryClient, listKey(type), id);
  dropDraftCopies(recordCopyPrefix(type, id));
}

export function useBulkDeleteEntities(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (ids: readonly string[]) => apiRequest<Written<EntityRecord[]>>(`${typePath(type)}/delete`, { method: "POST", body: { ids } }),
    undoable: true,
    cache: (queryClient, records) => {
      for (const record of records) {
        dropDeleted(queryClient, type, record.id);
        forgetRecord(queryClient, type, record.id);
      }
    },
    refetch: entityWrites,
  });
}

// The refetch waits for `onDeleted`, so a page showing the record has left before it could read as missing. Its own
// query goes only then: dropped while its page still shows, it would load again there.
export function useDeleteEntity(type: EntityType, onDeleted: () => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<EntityRecord>>(recordApiPath(type, id), { method: "DELETE" }),
    undoable: true,
    errorToast: "Couldn't delete it.",
    cache: (queryClient, record) => dropDeleted(queryClient, type, record.id),
    onSuccess: async (record) => {
      await onDeleted();
      forgetRecord(queryClient, type, record.id);
    },
    refetch: entityWrites,
  });
}

export function fetchEntityReferences(type: EntityType, id: string): Promise<EntityReferences> {
  return apiRequest<EntityReferences>(`${recordApiPath(type, id)}/references`);
}

export function fetchBulkReferences(type: EntityType, ids: readonly string[]): Promise<EntityReferences> {
  return apiRequest<EntityReferences>(`${typePath(type)}/references`, { method: "POST", body: { ids } });
}
