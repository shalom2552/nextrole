import {
  type ArchiveCounts,
  archiveCountsPath,
  type BulkSet,
  type ChangeKind,
  type ClearedFollowUp,
  copy,
  type EntityRecord,
  type EntityReferences,
  type EntityType,
  type EntityValues,
  entityTitle,
  entityTypeOf,
  dayTimeAt,
  followUpField,
  withImplied,
  type Written,
  isArchived,
  type Noun,
  type Said,
  type ViewCut,
} from "@nextrole/shared";
import { type QueryClient, useMutationState, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { byTitle, dropRow, putRow } from "../api/cache";
import { apiRequest } from "../api/client";
import { doneSyncOf, pickAimOf, syncedKeys, syncedOnto } from "../api/done-sync";
import { tickKey, whileAimed, whileRolled } from "../api/pending-ticks";
import { putCopies } from "../api/record-copies";
import { sectionRead, useReadSinceMount } from "../api/query-client";
import { dropDraftCopies } from "../components/draft-copy";
import { focusMainColumnIfLost } from "../components/page-scroller";
import { archiveCountsKey, entitiesKey, filledCountsKey, viewCutRoot } from "../api/keys";
import { showToast, type ToastOffer, useUndoableMutation } from "../undo/undo";
import { useToday } from "../hooks/use-today";
import { pickSaid } from "./done-roll";

export function typePath(type: EntityType): string {
  return `/api/entities/${type.slug}`;
}

function recordApiPath(type: EntityType, id: string): string {
  return `${typePath(type)}/${id}`;
}

const listsKey = (type: EntityType) => [...entitiesKey, type.slug, "list"];

const listKey = (type: EntityType, archived = false) => [...listsKey(type), archived ? "archived" : "live"];

export const recordKey = (type: EntityType, id: string) => [...entitiesKey, type.slug, id];

export const recordCopyPrefix = (type: EntityType, id: string) => `${type.slug}/${id}/`;

export function useEntityList(type: EntityType, hideArchived = true) {
  return useQuery({
    queryKey: listKey(type),
    queryFn: () => apiRequest<EntityRecord[]>(typePath(type)),
    select: useLeavingIds(type, false, hideArchived),
  });
}

export function useArchivedList(type: EntityType, enabled = true, hideRestored = true) {
  return useQuery({
    queryKey: listKey(type, true),
    queryFn: () => apiRequest<EntityRecord[]>(`${typePath(type)}?archived=true`),
    enabled,
    select: useLeavingIds(type, true, hideRestored),
  });
}

export function useArchiveCounts() {
  return useQuery({ queryKey: archiveCountsKey, queryFn: () => apiRequest<ArchiveCounts>(archiveCountsPath) });
}

export const recordQuery = (type: EntityType, id: string) => ({ queryKey: recordKey(type, id), queryFn: () => apiRequest<EntityRecord>(recordApiPath(type, id)) });

const updateKey = (type: EntityType) => [...entitiesKey, type.slug, "update"];
const deleteKey = (type: EntityType) => [...entitiesKey, type.slug, "delete"];
const archiveKey = (type: EntityType, archived: boolean) => [...entitiesKey, type.slug, archived ? "archive" : "restore"];

function targetIds(variables: unknown): readonly string[] {
  if (typeof variables === "string") return [variables];
  if (Array.isArray(variables)) return variables.filter((value): value is string => typeof value === "string");
  if (variables && typeof variables === "object" && "id" in variables && typeof variables.id === "string") return [variables.id];
  return [];
}

function useLeavingIds(type: EntityType, archived: boolean, hideMoved: boolean): (rows: EntityRecord[]) => EntityRecord[] {
  const deleting = useMutationState({ filters: { mutationKey: deleteKey(type), status: "pending" }, select: (mutation) => targetIds(mutation.state.variables) });
  const moving = useMutationState({ filters: { mutationKey: archiveKey(type, !archived), status: "pending" }, select: (mutation) => targetIds(mutation.state.variables) });
  return useCallback(
    (rows: EntityRecord[]) => {
      const moved = hideMoved ? moving : [];
      if (deleting.length === 0 && moved.length === 0) return rows;
      const leaving = new Set([...deleting.flat(), ...moved.flat()]);
      return leaving.size === 0 ? rows : rows.filter((row) => !leaving.has(row.id));
    },
    [deleting, moving, hideMoved],
  );
}

interface EntityUpdate {
  id: string;
  values: EntityValues;
  said?: EntityEdit;
}

function useSavingValues(type: EntityType, id: string): (record: EntityRecord) => EntityRecord {
  const queryClient = useQueryClient();
  const saving = useMutationState({
    filters: { mutationKey: updateKey(type), status: "pending", predicate: (mutation) => (mutation.state.variables as EntityUpdate | undefined)?.id === id },
    select: (mutation) => (mutation.state.variables as EntityUpdate).values,
  });
  return useCallback(
    (record: EntityRecord) => {
      if (saving.length === 0) return record;
      let values = record.values;
      for (const sent of saving) {
        const sync = doneSyncOf(queryClient, type, sent);
        values = sync ? syncedOnto(values, sync) : { ...values, ...sent };
      }
      return { ...record, values };
    },
    [saving, queryClient, type],
  );
}

export function useEntity(type: EntityType, id: string) {
  const queryClient = useQueryClient();
  return useQuery({
    ...recordQuery(type, id),
    initialData: () => listedRow(queryClient, type, id)?.row,
    initialDataUpdatedAt: () => listedRow(queryClient, type, id)?.readAt,
    select: useSavingValues(type, id),
  });
}

export const dependentsQuery = (type: EntityType, id: string, dependent: EntityType) => ({
  queryKey: [...recordKey(type, id), dependent.slug],
  queryFn: () => apiRequest<EntityRecord[]>(`${recordApiPath(type, id)}/${dependent.slug}`),
  ...sectionRead,
});

export function useDependents(type: EntityType, id: string, dependent: EntityType) {
  return useQuery(dependentsQuery(type, id, dependent));
}

export function useEntities(records: readonly { type: EntityType; id: string }[]) {
  return useQueries({
    queries: records.map(({ type, id }) => recordQuery(type, id)),
  });
}

export const useEntityReadSincePageOpened = (type: EntityType, id: string) => useReadSinceMount(recordKey(type, id));

export const entityWrites = [entitiesKey, filledCountsKey];

const updateWrites = (type: EntityType) => {
  const builtIn = new Set<string>(entityTypeOf(type.slug)?.fields.map((field) => field.key));
  return ({ values }: { values: EntityValues }) => (Object.keys(values).every((key) => builtIn.has(key)) ? [entitiesKey] : entityWrites);
};

export function cacheRecord(queryClient: QueryClient, type: EntityType, record: EntityRecord, sent?: EntityValues) {
  const written = sent && [...Object.keys(withImplied(type, sent)), ...syncedKeys(type, doneSyncOf(queryClient, type, sent))];
  const onto = (cached: EntityRecord | undefined): EntityRecord => {
    if (!cached || !written) return record;
    const values = { ...cached.values };
    const computed = type.fields.flatMap((field) => (field.computed ? [field.key] : []));
    for (const key of [...written, ...computed]) values[key] = record.values[key];
    return { ...record, values, related: { ...cached.related, ...record.related } };
  };
  queryClient.setQueryData<EntityRecord>(recordKey(type, record.id), onto);
  putCopies(queryClient, type, record, onto);
  const archived = isArchived(record);
  const row = cachedRow(queryClient, type, record.id);
  dropRow(queryClient, listKey(type, !archived), record.id);
  putRow(queryClient, listKey(type, archived), onto(row), (a, b) => byTitle(entityTitle(type, a), entityTitle(type, b)) || (a.id < b.id ? -1 : 1));
}

const cachedRow = (queryClient: QueryClient, type: EntityType, id: string): EntityRecord | undefined =>
  [false, true].flatMap((archived) => queryClient.getQueryData<EntityRecord[]>(listKey(type, archived)) ?? []).find((row) => row.id === id);

interface ListedRow {
  row: EntityRecord;
  readAt: number;
}

function listedRow(queryClient: QueryClient, type: EntityType, id: string): ListedRow | undefined {
  const cache = queryClient.getQueryCache();
  for (const archived of [false, true]) {
    const state = cache.find<EntityRecord[]>({ queryKey: listKey(type, archived) })?.state;
    const row = state?.data?.find((one) => one.id === id);
    if (state && row) return { row, readAt: state.dataUpdatedAt };
  }
  for (const { state } of cache.findAll({ queryKey: viewCutRoot })) {
    const cut = state.data as ViewCut | undefined;
    const row = cut?.view.entityType === type.slug ? cut.groups.flatMap((group) => group.rows).find((one) => one.id === id) : undefined;
    if (row) return { row, readAt: state.dataUpdatedAt };
  }
  return undefined;
}

const cachedRecord = (queryClient: QueryClient, type: EntityType, id: string): EntityRecord | undefined =>
  queryClient.getQueryData<EntityRecord>(recordKey(type, id)) ?? listedRow(queryClient, type, id)?.row;

export type Created = Written<EntityRecord> & { clearedFollowUps?: readonly ClearedFollowUp[] };

export function typeOfSlug(slug: string): EntityType {
  const type = entityTypeOf(slug);
  if (!type) throw new Error(`no entity type ${slug}`);
  return type;
}

function followUpNow(queryClient: QueryClient, { type, id }: ClearedFollowUp): boolean {
  return dayTimeAt(cachedRecord(queryClient, typeOfSlug(type), id)?.values[followUpField.key]) !== null;
}

export function useKeepFollowUps() {
  const queryClient = useQueryClient();
  const { mutateAsync: keep } = useUndoableMutation({
    mutationFn: async (cleared: readonly ClearedFollowUp[]): Promise<Written<EntityRecord[]>> => {
      const answers = await Promise.all(
        cleared.map(({ type, id, followUp }) => apiRequest<Written<EntityRecord>>(recordApiPath(typeOfSlug(type), id), { method: "PATCH", body: { [followUpField.key]: followUp } })),
      );
      return { data: answers.map((answer) => answer.data), change: answers.at(-1)?.change ?? null };
    },
    said: { kind: "edited" },
    errorToast: (cleared) => copy.records.followUps.keepError(cleared.length),
    cache: (client, records, cleared) => {
      for (const [index, record] of records.entries()) {
        const { type, followUp } = cleared[index] as ClearedFollowUp;
        cacheRecord(client, typeOfSlug(type), record, { [followUpField.key]: followUp });
      }
    },
    refetch: [entitiesKey],
  });
  return useCallback(
    ({ clearedFollowUps: cleared = [] }: Created): ToastOffer | undefined =>
      cleared.length === 0
        ? undefined
        : {
            note: copy.records.followUps.cleared(cleared.length),
            action: copy.records.followUps.keep(cleared.length),
            onAction: async () => {
              const keeping = cleared.filter((each) => !followUpNow(queryClient, each));
              if (keeping.length === 0) return;
              try {
                await keep(keeping);
              } catch {
                void queryClient.invalidateQueries({ queryKey: entitiesKey });
                return;
              }
              showToast(copy.records.followUps.kept(keeping.length));
            },
          },
    [keep, queryClient],
  );
}

export function useCreateEntity(type: EntityType, said: Said = { kind: "added", thing: type.labels }, { waitsForRefetch = false } = {}) {
  return useUndoableMutation({
    waitsForRefetch,
    mutationFn: (values: EntityValues) => apiRequest<Created>(typePath(type), { method: "POST", body: values }),
    said,
    cache: (queryClient, record) => cacheRecord(queryClient, type, record),
    refetch: entityWrites,
    offer: useKeepFollowUps(),
  });
}

export function useDuplicateEntity(type: EntityType, name: string) {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<EntityRecord>>(`${recordApiPath(type, id)}/duplicate`, { method: "POST", body: {} }),
    said: { kind: "duplicated", thing: type.labels },
    errorToast: copy.records.delete.duplicateError(name),
    cache: (queryClient, record) => cacheRecord(queryClient, type, record),
    refetch: entityWrites,
  });
}

export interface EntityEdit {
  kind: ChangeKind;
  thing?: Noun;
  note?: string;
}

const editSaid = (type: EntityType, { kind, thing = type.labels, note }: EntityEdit): Said => (kind === "edited" || kind === "saved" ? { kind } : { kind, thing, ...(note !== undefined && { note }) });

function sendAimed<T>(queryClient: QueryClient, type: EntityType, ids: readonly string[], values: EntityValues, send: () => Promise<T>): Promise<T> {
  const pick = pickAimOf(queryClient, type, values, (id) => cachedRecord(queryClient, type, id)?.values, ids);
  if (!pick) return send();
  const keys = ids.map((id) => tickKey(type.slug, id));
  return pick.rolls ? whileRolled(queryClient, keys, send) : whileAimed(queryClient, keys, pick.aim, send);
}

export function useUpdateEntity(type: EntityType) {
  const queryClient = useQueryClient();
  const today = useToday();
  const mutation = useUndoableMutation({
    mutationKey: updateKey(type),
    mutationFn: ({ id, values }: EntityUpdate) => apiRequest<Written<EntityRecord>>(recordApiPath(type, id), { method: "PATCH", body: values }),
    said: ({ id, values, said }, record) => editSaid(type, pickSaid(queryClient, type, cachedRecord(queryClient, type, id), record, values, today) ?? said ?? { kind: "edited" }),
    cache: (client, record, { values }) => cacheRecord(client, type, record, values),
    refetch: updateWrites(type),
  });
  const { mutateAsync: send } = mutation;
  const mutateAsync = useCallback((update: EntityUpdate) => sendAimed(queryClient, type, [update.id], update.values, () => send(update)), [queryClient, type, send]);
  const mutate = useCallback((update: EntityUpdate) => void mutateAsync(update).catch(() => {}), [mutateAsync]);
  return { ...mutation, mutate, mutateAsync };
}

type BulkUpdate = BulkSet & { note?: string };

export function useBulkUpdateEntities(type: EntityType, kind: ChangeKind) {
  const queryClient = useQueryClient();
  const mutation = useUndoableMutation({
    mutationFn: ({ ids, values }: BulkUpdate) => apiRequest<Written<EntityRecord[]>>(typePath(type), { method: "PATCH", body: { ids, values } }),
    said: ({ note }, records) => ({ kind, thing: type.labels, n: records.length, ...(note && { note }) }),
    cache: (client, records, { values }) => {
      for (const record of records) cacheRecord(client, type, record, values);
    },
    refetch: updateWrites(type),
  });
  const { mutateAsync: send } = mutation;
  const mutateAsync = useCallback((update: BulkUpdate) => sendAimed(queryClient, type, update.ids, update.values, () => send(update)), [queryClient, type, send]);
  const mutate = useCallback((update: BulkUpdate) => void mutateAsync(update).catch(() => {}), [mutateAsync]);
  return { ...mutation, mutate, mutateAsync };
}

function forgetRecord(queryClient: QueryClient, type: EntityType, id: string) {
  queryClient.removeQueries({ queryKey: recordKey(type, id), exact: true });
}

function dropDeleted(queryClient: QueryClient, type: EntityType, ids: readonly string[]) {
  const dropped = new Set(ids);
  for (const id of ids) {
    dropRow(queryClient, listsKey(type), id);
    dropDraftCopies(recordCopyPrefix(type, id));
  }
  queryClient.setQueriesData<ViewCut>({ queryKey: viewCutRoot }, (cut) =>
    cut?.view.entityType === type.slug ? { ...cut, groups: cut.groups.map((group) => ({ ...group, rows: group.rows.filter((row) => !dropped.has(row.id)) })) } : cut,
  );
}

export function useBulkDeleteEntities(type: EntityType) {
  return useUndoableMutation({
    mutationKey: deleteKey(type),
    mutationFn: (ids: readonly string[]) => apiRequest<Written<EntityRecord[]>>(`${typePath(type)}/delete`, { method: "POST", body: { ids } }),
    said: (_, records) => ({ kind: "deleted", thing: type.labels, n: records.length }),
    cache: (queryClient, records) => {
      dropDeleted(
        queryClient,
        type,
        records.map((record) => record.id),
      );
      for (const record of records) forgetRecord(queryClient, type, record.id);
    },
    refetch: entityWrites,
  });
}

interface DeleteOptions {
  errorToast?: string;
  onDeleted?: () => Promise<unknown>;
}

export function useDeleteEntity(type: EntityType, { errorToast, onDeleted }: DeleteOptions = {}) {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationKey: deleteKey(type),
    mutationFn: (id: string) => apiRequest<Written<EntityRecord>>(recordApiPath(type, id), { method: "DELETE" }),
    said: { kind: "deleted", thing: type.labels },
    errorToast,
    cache: (queryClient, record) => dropDeleted(queryClient, type, [record.id]),
    onSuccess: async (record) => {
      await onDeleted?.();
      forgetRecord(queryClient, type, record.id);
      focusMainColumnIfLost();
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

const archiveSegment = (archived: boolean) => (archived ? "archive" : "restore");

export interface ArchiveTarget {
  id: string;
  name: string;
}

export function useArchiveEntity(type: EntityType, archived: boolean) {
  return useUndoableMutation({
    mutationKey: archiveKey(type, archived),
    mutationFn: ({ id }: ArchiveTarget) => apiRequest<Written<EntityRecord>>(`${recordApiPath(type, id)}/${archiveSegment(archived)}`, { method: "POST", body: {} }),
    said: { kind: archived ? "archived" : "restored", thing: type.labels },
    errorToast: ({ name }) => (archived ? copy.records.archiving.archiveError(name) : copy.records.archiving.restoreError(name)),
    cache: (queryClient, record) => cacheRecord(queryClient, type, record),
    refetch: [entitiesKey],
  });
}

export function useBulkArchiveEntities(type: EntityType, archived: boolean) {
  return useUndoableMutation({
    mutationKey: archiveKey(type, archived),
    mutationFn: (ids: readonly string[]) => apiRequest<Written<EntityRecord[]>>(`${typePath(type)}/${archiveSegment(archived)}`, { method: "POST", body: { ids } }),
    said: (_, records) => ({ kind: archived ? "archived" : "restored", thing: type.labels, n: records.length }),
    cache: (queryClient, records) => {
      for (const record of records) cacheRecord(queryClient, type, record);
    },
    refetch: [entitiesKey],
  });
}
