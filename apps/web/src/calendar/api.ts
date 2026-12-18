import {
  type BlockTimes,
  blockType,
  blockValues,
  type ChangeKind,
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
  isBlockItem,
  isDetachedDay,
  occurrenceDeletePath,
  occurrencePath,
  type OpenTask,
  openTasksQuery,
  type OccurrenceScope,
  resolveEntityType,
  seriesShapeOf,
  type TodayAsked,
  type TodayCut,
  todayQuery,
  type Written,
} from "@nextrole/shared";
import { type QueryClient, type QueryKey, queryOptions, type UseQueryResult, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { apiRequest, browserTimeZone } from "../api/client";
import { datedRoot, entitiesKey, notificationsKey, openTasksRoot, searchKey, todayRoot } from "../api/keys";
import { keptTicks, type Ticked } from "../api/record-copies";
import { focusMainColumnIfLost } from "../components/page-scroller";
import { cacheRecord, recordKey } from "../entities/api";
import { showErrorToast, useUndoableMutation } from "../undo/undo";
import { useWeekStart } from "../settings/api";
import { itemKey, pieceKey } from "./layout";
import { answered, becameOf, becomes, enqueue, gateOf, hold, type Line, lineOf, markStale, settled } from "./write-lines";

const weekFresh = 60_000;

export const datedKey = (range: DatedRange) => [...datedRoot, range.from, range.to, range.timeZone, range.weekStart];

export interface DatedWeek extends DatedAnswer {
  range: DatedRange;
}

export const datedRowKey = (item: DatedItem) => `${item.type}:${item.id}:${item.field}:${item.day}`;

const heldWhenTicked = (item: DatedItem) => item.rule !== undefined;

function datedOptions(queryClient: QueryClient, range: DatedRange) {
  const queryKey = datedKey(range);
  return queryOptions({
    queryKey,
    queryFn: async (): Promise<DatedWeek> => {
      const answer = await apiRequest<DatedAnswer>(datedQuery(range));
      const { items } = keptTicks(queryClient, answer.items, queryClient.getQueryData<DatedWeek>(queryKey)?.items, datedRowKey, heldWhenTicked);
      return { ...answer, items, range };
    },
    staleTime: weekFresh,
  });
}

export type Placed = "drawn" | "away" | "gone" | null;

export function placedOn(queryClient: QueryClient, week: DatedWeek | undefined, settled: boolean, on: string, key: string): Placed {
  const holds = (items: readonly DatedItem[] | undefined) => items?.some((item) => isBlockItem(item) && pieceKey(item) === key) === true;
  if (!week) return null;
  if (holds(week.items)) return "drawn";
  if (on < week.range.from || on > week.range.to) return "away";
  if (!settled || queryClient.isFetching({ queryKey: datedRoot }) > 0) return null;
  return queryClient.getQueriesData<DatedWeek>({ queryKey: datedRoot }).some(([, each]) => holds(each?.items)) ? "drawn" : "gone";
}

export interface DatedWeeks {
  data: DatedWeek | undefined;
  isFetching: boolean;
  error: Error | null;
  failureReason: Error | null;
  reading: boolean;
  refetch: () => Promise<unknown>;
}

const joinKey = (item: DatedItem) => (isBlockItem(item) ? itemKey(item) : datedRowKey(item));

function joinWeeks(answers: readonly UseQueryResult<DatedWeek>[]): DatedWeeks {
  const read: DatedWeek[] = [];
  for (const answer of answers) {
    if (!answer.data) break;
    read.push(answer.data);
  }
  const items = new Map<string, DatedItem>();
  for (const week of read) for (const item of week.items) if (!items.has(joinKey(item))) items.set(joinKey(item), item);
  const first = read[0];
  const last = read.at(-1);
  const failed = answers.find((answer) => answer.error !== null || answer.failureReason !== null);
  return {
    data: first && last ? { items: [...items.values()], range: { ...first.range, to: last.range.to } } : undefined,
    isFetching: answers.some((answer) => answer.isFetching),
    error: failed?.error ?? null,
    failureReason: failed?.failureReason ?? null,
    reading: read.length < answers.length,
    refetch: () => Promise.all(answers.filter((answer) => answer.error !== null).map((answer) => answer.refetch())),
  };
}

export function useDatedWeeks(ranges: readonly DatedRange[]): DatedWeeks {
  const queryClient = useQueryClient();
  return useQueries({ queries: ranges.map((range) => datedOptions(queryClient, range)), combine: joinWeeks });
}

export function useBesideWeeks(ranges: readonly DatedRange[], drawn: boolean): DatedWeeks {
  const queryClient = useQueryClient();
  return useQueries({
    queries: ranges.map((range) => ({ ...datedOptions(queryClient, range), enabled: (query: { state: { data: unknown } }) => drawn && query.state.data === undefined })),
    combine: joinWeeks,
  });
}

export function useDatedAhead(loaded: boolean, ahead: readonly DatedRange[]) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!loaded || gateOf(queryClient).holds > 0) return;
    for (const next of ahead) void queryClient.prefetchQuery(datedOptions(queryClient, next));
  }, [loaded, ahead, queryClient]);
}

export function useDated(range: DatedRange, ahead: readonly DatedRange[] = []) {
  const queryClient = useQueryClient();
  const query = useQuery(datedOptions(queryClient, range));
  useDatedAhead(query.data !== undefined, ahead);
  return query;
}

const blocksPath = `/api/entities/${blockType.slug}`;

export const blockFields = datedFieldsOf(resolveEntityType(blockType, []));

export const itemValues = (item: DatedItem): EntityValues => ({ name: item.title, color: item.color, ...(item.at && item.end ? blockValues({ start: item.at, end: item.end }) : {}) });

const seriesKeys = seriesShapeOf(blockType).keys;

function putItems(queryClient: QueryClient, drop: (item: DatedItem) => boolean, record: { id: string; values: EntityValues } | null, marks: Pick<DatedItem, "routine"> = {}) {
  for (const [key, week] of queryClient.getQueriesData<DatedWeek>({ queryKey: datedRoot })) {
    if (!week) continue;
    const kept = week.items.filter((item) => !drop(item));
    const drawn = record ? datedItemsOf(blockFields, record, week.range).map((item) => ({ ...item, title: entityTitle(blockType, record), ...marks })) : [];
    queryClient.setQueryData<DatedWeek>(key, { ...week, items: [...kept, ...drawn] });
  }
}

const putBlock = (queryClient: QueryClient, id: string, values: EntityValues | null) => putItems(queryClient, (item) => isBlockItem(item, id), values && { id, values });

function putPiece(queryClient: QueryClient, piece: DatedItem, values: EntityValues | null, id = piece.id) {
  const key = pieceKey(piece);
  const part = values && { ...values, [seriesKeys.link]: piece.series ?? piece.id, [seriesKeys.day]: piece.occurrence ?? null, [seriesKeys.skipped]: false };
  putItems(queryClient, (item) => isBlockItem(item) && pieceKey(item) === key, part && { id, values: part }, piece.routine && { routine: piece.routine });
}

function dropFrom(queryClient: QueryClient, piece: DatedItem, scope: OccurrenceScope) {
  const series = piece.series ?? piece.id;
  const from = scope === "all" ? "" : (piece.occurrence ?? "");
  putItems(queryClient, (item) => isBlockItem(item) && item.occurrence !== undefined && item.occurrence >= from && (item.series ?? item.id) === series, null);
}

interface Cut<Item extends Ticked> {
  items: Item[];
  total: number;
}

export const todayRowKey = (item: DatedItem) => `${item.type}:${item.id}:${item.at ?? ""}`;
export const openTaskKey = (item: OpenTask) => `${item.type}:${item.id}`;

function useKeptCut<Item extends Ticked>(queryKey: QueryKey, path: string, keyOf: (item: Item) => string) {
  const queryClient = useQueryClient();
  return useQuery({
    queryKey,
    queryFn: async () => {
      const answer = await apiRequest<Cut<Item>>(path);
      const { items, kept } = keptTicks(queryClient, answer.items, queryClient.getQueryData<Cut<Item>>(queryKey)?.items, keyOf);
      return { items, total: answer.total + kept.length };
    },
  });
}

export const useTodayCut = (asked: TodayAsked) => useQuery({ queryKey: [...todayRoot, asked], queryFn: () => apiRequest<TodayCut>(todayQuery(asked)) });

export function useOpenTasks() {
  const timeZone = browserTimeZone();
  return useKeptCut<OpenTask>([...openTasksRoot, timeZone], openTasksQuery(timeZone), openTaskKey);
}

function useTicksForgotten(root: QueryKey) {
  const queryClient = useQueryClient();
  useEffect(
    () => () => {
      queryClient.setQueriesData<Cut<Ticked>>({ queryKey: root }, (cut) => cut && { items: cut.items.filter((item) => !item.done), total: cut.total - cut.items.filter((item) => item.done).length });
    },
    [queryClient, root],
  );
}

export const useOpenTasksTicksForgotten = () => useTicksForgotten(openTasksRoot);

export function useDatedTicksForgotten() {
  const queryClient = useQueryClient();
  useEffect(
    () => () => {
      queryClient.setQueriesData<DatedWeek>({ queryKey: datedRoot }, (week) =>
        week?.items.some((item) => item.done && heldWhenTicked(item)) ? { ...week, items: week.items.filter((item) => !(item.done && heldWhenTicked(item))) } : undefined,
      );
    },
    [queryClient],
  );
}

function holdSeries(queryClient: QueryClient): () => void {
  const release = hold(queryClient);
  return () => {
    markStale(gateOf(queryClient), [entitiesKey]);
    release();
    void queryClient.resetQueries({ queryKey: datedRoot, predicate: (query) => query.isDisabled() });
  };
}

const blockLine = (queryClient: QueryClient, id: string, base: EntityValues) => lineOf(gateOf(queryClient), id, id, base, datedRoot, (shown) => putBlock(queryClient, id, shown));

function drawnBlock(queryClient: QueryClient, matches: (item: DatedItem) => boolean): DatedItem | undefined {
  for (const [, week] of queryClient.getQueriesData<DatedWeek>({ queryKey: datedRoot })) {
    const found = week?.items.find((item) => isBlockItem(item) && matches(item));
    if (found) return found;
  }
  return undefined;
}

function dayLine(queryClient: QueryClient, piece: DatedItem) {
  const gate = gateOf(queryClient);
  const key = pieceKey(piece);
  const record = becameOf(gate, key, () => drawnBlock(queryClient, (item) => pieceKey(item) === key) !== undefined);
  if (record !== null) return blockLine(queryClient, record, itemValues(drawnBlock(queryClient, (item) => item.id === record) ?? piece));
  return lineOf(gate, key, null, itemValues(piece), datedRoot, (shown) => putPiece(queryClient, piece, shown));
}

function cacheAnswer(queryClient: QueryClient, record: EntityRecord, write: number, values?: EntityValues) {
  answered(queryClient, record.id, write, record.values, () => {
    cacheRecord(queryClient, blockType, record, values);
    putBlock(queryClient, record.id, record.values);
  });
}

function cachePiece(queryClient: QueryClient, piece: DatedItem, record: EntityRecord, write: number) {
  const unchanged = record.id === (piece.series ?? piece.id);
  answered(queryClient, pieceKey(piece), write, unchanged ? null : record.values, () => {
    cacheRecord(queryClient, blockType, record);
    if (!unchanged && !isDetachedDay(piece, record)) putPiece(queryClient, piece, record.values, record.id);
  });
}

function detach(queryClient: QueryClient, line: Line<EntityValues>, piece: DatedItem, id: string) {
  const key = pieceKey(piece);
  becomes(queryClient, line, id, (shown) => putItems(queryClient, (item) => isBlockItem(item) && (pieceKey(item) === key || item.id === id), shown && { id, values: shown }));
}

const mayRemind = (queryClient: QueryClient, id: string) => queryClient.getQueryData<EntityRecord>(recordKey(blockType, id))?.values[seriesKeys.remind] !== null;

interface PieceWrite {
  piece: DatedItem;
  scope: OccurrenceScope;
}

const said = (kind: ChangeKind) => ({ kind, thing: blockType.labels });

const dayOf = (piece: DatedItem) => [blockType.slug, piece.series ?? piece.id, piece.occurrence ?? ""] as const;

const spanOf = ({ start, end }: BlockTimes) => Date.parse(end) - Date.parse(start);

export const placedKind = (item: DatedItem, times: BlockTimes): ChangeKind => (item.at && item.end && spanOf(times) !== spanOf({ start: item.at, end: item.end }) ? "resized" : "moved");

interface BlockWrites {
  create: (values: EntityValues) => Promise<EntityRecord>;
  save: (id: string, values: EntityValues, base: EntityValues, kind?: ChangeKind) => Promise<void>;
  place: (item: DatedItem, times: BlockTimes) => void;
  pause: () => () => void;
  remove: (id: string, base: EntityValues) => void;
  occurrence: (piece: DatedItem, scope: OccurrenceScope, values: EntityValues | null, kind?: ChangeKind, whole?: EntityValues) => Promise<EntityRecord | null>;
  settled: () => Promise<void>;
}

export function useBlockWrites(): BlockWrites {
  const queryClient = useQueryClient();
  const weekStart = useWeekStart();
  const { mutateAsync: post } = useUndoableMutation({
    mutationFn: (values: EntityValues) => apiRequest<Written<EntityRecord>>(blocksPath, { method: "POST", body: values }),
    said: said("added"),
    cache: (client, record) => cacheAnswer(client, record, 0),
    refetch: [],
  });
  const { mutateAsync: patch } = useUndoableMutation({
    mutationFn: ({ id, values }: { id: string; values: EntityValues; write: number; kind: ChangeKind }) => apiRequest<Written<EntityRecord>>(`${blocksPath}/${id}`, { method: "PATCH", body: values }),
    said: ({ kind }) => said(kind),
    cache: (client, record, { values, write }) => cacheAnswer(client, record, write, values),
    refetch: [searchKey],
  });
  const { mutateAsync: erase } = useUndoableMutation({
    mutationFn: ({ id }: { id: string; name: string }) => apiRequest<Written<EntityRecord>>(`${blocksPath}/${id}`, { method: "DELETE" }),
    said: said("deleted"),
    errorToast: ({ name }) => copy.records.delete.error(name),
    cache: (client, record) => {
      putBlock(client, record.id, null);
      client.removeQueries({ queryKey: recordKey(blockType, record.id), exact: true });
    },
    onSuccess: focusMainColumnIfLost,
    refetch: [],
  });

  const { mutateAsync: patchDay } = useUndoableMutation({
    mutationFn: ({ piece, scope, values, whole }: PieceWrite & { values: EntityValues; whole?: EntityValues; write: number; kind: ChangeKind }) =>
      apiRequest<Written<EntityRecord>>(occurrencePath(...dayOf(piece)), { method: "PATCH", body: { scope, values, ...(whole && { whole }), timeZone: browserTimeZone(), weekStart } }),
    said: ({ kind }) => said(kind),
    cache: (client, record, { piece, scope, whole, write }) => {
      if (scope !== "day") {
        cacheRecord(client, blockType, record);
        return;
      }
      cachePiece(client, piece, record, write);
      if (whole) client.setQueryData<EntityRecord>(recordKey(blockType, piece.series ?? piece.id), (was) => was && { ...was, values: { ...was.values, ...whole } });
    },
    refetch: ({ scope, whole }) => (scope === "day" && !whole ? [] : [searchKey]),
  });
  const { mutateAsync: eraseDay } = useUndoableMutation({
    mutationFn: ({ piece, scope }: PieceWrite) => apiRequest<Written<EntityRecord>>(occurrenceDeletePath(...dayOf(piece), scope, browserTimeZone(), weekStart), { method: "DELETE" }),
    said: said("deleted"),
    errorToast: ({ piece }) => copy.records.delete.error(piece.title),
    cache: () => {},
    onSuccess: focusMainColumnIfLost,
    refetch: [],
  });

  return useMemo<BlockWrites>(() => {
    const gate = gateOf(queryClient);
    const save = async (id: string, values: EntityValues, base: EntityValues, kind: ChangeKind = "edited") => {
      const line = blockLine(queryClient, id, base);
      if (line.deleted) return;
      line.shown = { ...line.shown, ...values };
      const stale: QueryKey[] = [datedRoot];
      await enqueue(queryClient, line, stale, async (write) => {
        const { data } = await patch({ id: line.record ?? id, values, write, kind });
        if (values[seriesKeys.remind] !== undefined || data.values[seriesKeys.remind] != null) stale.push(notificationsKey);
      });
    };
    return {
      create: async (values) => {
        const release = hold(queryClient);
        try {
          const { data } = await post(values);
          markStale(gate, [entitiesKey]);
          return data;
        } finally {
          release();
        }
      },
      save,
      place: (item, times) => {
        if (!item.at || !item.end) return;
        const moved = Date.parse(times.start) !== Date.parse(item.at);
        save(item.id, moved ? blockValues(times) : { end: times.end }, itemValues(item), placedKind(item, times)).catch((error: unknown) =>
          showErrorToast(error, moved ? copy.records.blocks.moveError(item.title) : copy.records.blocks.timeError(item.title)),
        );
      },
      pause: () => hold(queryClient),
      remove: (id, base) => {
        const line = blockLine(queryClient, id, base);
        if (line.deleted) return;
        line.deleted = true;
        enqueue(queryClient, line, [entitiesKey], () => erase({ id: line.record ?? id, name: String(line.shown.name ?? "") })).catch(() => {});
      },
      occurrence: async (piece, scope, values, kind = "edited", whole) => {
        if (scope !== "day") {
          const release = holdSeries(queryClient);
          try {
            if (values === null) {
              await queryClient.cancelQueries({ queryKey: datedRoot });
              dropFrom(queryClient, piece, scope);
            }
            const { data } = values === null ? await eraseDay({ piece, scope }) : await patchDay({ piece, scope, values, write: 0, kind });
            return data;
          } finally {
            release();
          }
        }
        const line = dayLine(queryClient, piece);
        if (line.deleted) return null;
        if (values === null) line.deleted = true;
        else line.shown = { ...line.shown, ...values };
        let written: EntityRecord | null = null;
        const stale: QueryKey[] = [
          values === null ? entitiesKey : datedRoot,
          ...(mayRemind(queryClient, piece.series ?? piece.id) ? [notificationsKey] : []),
          ...(whole ? [recordKey(blockType, piece.series ?? piece.id)] : []),
        ];
        await enqueue(queryClient, line, stale, async (write) => {
          const { record } = line;
          if (record !== null) {
            written = (values === null ? await erase({ id: record, name: String(line.shown.name ?? "") }) : await patch({ id: record, values, write, kind })).data;
            return;
          }
          written = (values === null ? await eraseDay({ piece, scope }) : await patchDay({ piece, scope, values, whole, write, kind })).data;
          if (written?.values[seriesKeys.remind] != null) stale.push(notificationsKey);
          if (written && isDetachedDay(piece, written)) detach(queryClient, line, piece, written.id);
        });
        return written;
      },
      settled: () => settled(gate),
    };
  }, [queryClient, post, patch, erase, patchDay, eraseDay]);
}
