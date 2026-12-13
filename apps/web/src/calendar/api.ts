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
import { datedRoot, entitiesKey, openTasksRoot, searchKey, todayRoot } from "../api/keys";
import { keptTicks, type Ticked } from "../api/record-copies";
import { focusMainColumnIfLost } from "../components/page-scroller";
import { cacheRecord, recordKey } from "../entities/api";
import { showErrorToast, useUndoableMutation } from "../undo/undo";
import { useWeekStart } from "../settings/api";
import { pieceKey } from "./layout";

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

export function useBesideDated(range: DatedRange, drawn: boolean) {
  const queryClient = useQueryClient();
  return useQuery({ ...datedOptions(queryClient, range), enabled: (query) => drawn && query.state.data === undefined });
}

export interface DatedWeeks {
  data: DatedWeek | undefined;
  isFetching: boolean;
  error: Error | null;
  failureReason: Error | null;
  reading: boolean;
  refetch: () => Promise<unknown>;
}

const joinKey = (item: DatedItem) => (isBlockItem(item) ? `${item.type}:${pieceKey(item)}:${item.field}` : datedRowKey(item));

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
    data: first && last ? { items: [...items.values()], more: {}, range: { ...first.range, to: last.range.to } } : undefined,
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

export function useDated(range: DatedRange, ahead: readonly DatedRange[] = []) {
  const queryClient = useQueryClient();
  const query = useQuery(datedOptions(queryClient, range));
  const loaded = query.data !== undefined;
  useEffect(() => {
    if (!loaded || gateOf(queryClient).holds > 0) return;
    for (const next of ahead) void queryClient.prefetchQuery(datedOptions(queryClient, next));
  }, [loaded, ahead, queryClient]);
  return query;
}

const blocksPath = `/api/entities/${blockType.slug}`;

export const blockFields = datedFieldsOf(resolveEntityType(blockType, []));

export const itemValues = (item: DatedItem): EntityValues => ({ name: item.title, color: item.color, ...(item.at && item.end ? blockValues({ start: item.at, end: item.end }) : {}) });

const seriesKeys = seriesShapeOf(blockType).keys;

function putItems(queryClient: QueryClient, drop: (item: DatedItem) => boolean, record: { id: string; values: EntityValues } | null) {
  for (const [key, week] of queryClient.getQueriesData<DatedWeek>({ queryKey: datedRoot })) {
    if (!week) continue;
    const kept = week.items.filter((item) => !drop(item));
    const drawn = record ? datedItemsOf(blockFields, record, week.range).map((item) => ({ ...item, title: entityTitle(blockType, record) })) : [];
    queryClient.setQueryData<DatedWeek>(key, { ...week, items: [...kept, ...drawn] });
  }
}

const putBlock = (queryClient: QueryClient, id: string, values: EntityValues | null) => putItems(queryClient, (item) => isBlockItem(item, id), values && { id, values });

function putPiece(queryClient: QueryClient, piece: DatedItem, values: EntityValues | null, id = piece.id) {
  const key = pieceKey(piece);
  const part = values && { ...values, [seriesKeys.link]: piece.series ?? piece.id, [seriesKeys.day]: piece.occurrence ?? null, [seriesKeys.skipped]: false };
  putItems(queryClient, (item) => isBlockItem(item) && pieceKey(item) === key, part && { id, values: part });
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

interface Line {
  writes: number;
  pending: number;
  queue: Promise<unknown>;
  confirmed: EntityValues;
  shown: EntityValues;
  deleted: boolean;
  put: (values: EntityValues | null) => void;
}

interface Gate {
  holds: number;
  stale: QueryKey | null;
  lines: Map<string, Line>;
  reloaded: Promise<void>;
  waiting: (() => void)[];
}

const gates = new WeakMap<QueryClient, Gate>();

function gateOf(queryClient: QueryClient): Gate {
  const known = gates.get(queryClient);
  if (known) return known;
  const gate: Gate = { holds: 0, stale: null, lines: new Map(), reloaded: Promise.resolve(), waiting: [] };
  gates.set(queryClient, gate);
  return gate;
}

function markStale(gate: Gate, key: QueryKey) {
  gate.stale = gate.stale === entitiesKey || key === entitiesKey ? entitiesKey : datedRoot;
}

function hold(queryClient: QueryClient): () => void {
  const gate = gateOf(queryClient);
  gate.holds += 1;
  let held = true;
  return () => {
    if (!held) return;
    held = false;
    gate.holds -= 1;
    if (gate.holds > 0) return;
    const stale = gate.stale;
    gate.stale = null;
    if (stale) gate.reloaded = queryClient.invalidateQueries({ queryKey: stale });
    const waiting = gate.waiting.splice(0);
    void gate.reloaded.then(() => {
      for (const done of waiting) done();
    });
  };
}

const settled = (gate: Gate) => (gate.holds > 0 ? new Promise<void>((done) => gate.waiting.push(done)) : gate.reloaded);

function holdSeries(queryClient: QueryClient): () => void {
  const release = hold(queryClient);
  return () => {
    markStale(gateOf(queryClient), entitiesKey);
    release();
    void queryClient.resetQueries({ queryKey: datedRoot, predicate: (query) => query.isDisabled() });
  };
}

function lineOf(gate: Gate, key: string, base: EntityValues, put: Line["put"]): Line {
  const known = gate.lines.get(key);
  if (known) return known;
  const line: Line = { writes: 0, pending: 0, queue: Promise.resolve(), confirmed: base, shown: base, deleted: false, put };
  gate.lines.set(key, line);
  return line;
}

function draw(queryClient: QueryClient, line: Line) {
  void queryClient.cancelQueries({ queryKey: datedRoot }).then(() => line.put(line.deleted ? null : line.shown));
}

async function enqueue(queryClient: QueryClient, id: string, line: Line, stale: QueryKey, send: (write: number) => Promise<unknown>): Promise<void> {
  const gate = gateOf(queryClient);
  const release = hold(queryClient);
  const write = ++line.writes;
  const outranked = () => line.deleted && write !== line.writes;
  line.pending += 1;
  const sent = line.queue.then(() => (outranked() ? null : send(write)));
  line.queue = sent.catch(() => {});
  draw(queryClient, line);
  try {
    await sent;
  } catch (error) {
    if (outranked()) return;
    if (write === line.writes) {
      line.shown = line.confirmed;
      line.deleted = false;
      draw(queryClient, line);
    }
    throw error;
  } finally {
    markStale(gate, stale);
    line.pending -= 1;
    if (line.pending === 0) gate.lines.delete(id);
    release();
  }
}

function cacheAnswer(queryClient: QueryClient, record: EntityRecord, write: number, values?: EntityValues) {
  const line = gateOf(queryClient).lines.get(record.id);
  if (line) line.confirmed = record.values;
  if (line && (write !== line.writes || line.deleted)) return;
  if (line) line.shown = record.values;
  cacheRecord(queryClient, blockType, record, values);
  putBlock(queryClient, record.id, record.values);
}

function cachePiece(queryClient: QueryClient, piece: DatedItem, record: EntityRecord, write: number) {
  const line = gateOf(queryClient).lines.get(pieceKey(piece));
  if (line) line.confirmed = record.values;
  if (line && (write !== line.writes || line.deleted)) return;
  if (line) line.shown = record.values;
  cacheRecord(queryClient, blockType, record);
  putPiece(queryClient, piece, record.values, record.id);
}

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
  occurrence: (piece: DatedItem, scope: OccurrenceScope, values: EntityValues | null, kind?: ChangeKind) => Promise<EntityRecord | null>;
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
    mutationFn: ({ piece, scope, values }: PieceWrite & { values: EntityValues; write: number; kind: ChangeKind }) =>
      apiRequest<Written<EntityRecord>>(occurrencePath(...dayOf(piece)), { method: "PATCH", body: { scope, values, timeZone: browserTimeZone(), weekStart } }),
    said: ({ kind }) => said(kind),
    cache: (client, record, { piece, scope, write }) => (scope === "day" ? cachePiece(client, piece, record, write) : cacheRecord(client, blockType, record)),
    refetch: ({ scope }) => (scope === "day" ? [] : [searchKey]),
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
      const line = lineOf(gate, id, base, (shown) => putBlock(queryClient, id, shown));
      if (line.deleted) return;
      line.shown = { ...line.shown, ...values };
      await enqueue(queryClient, id, line, datedRoot, (write) => patch({ id, values, write, kind }));
    };
    return {
      create: async (values) => {
        const release = hold(queryClient);
        try {
          const { data } = await post(values);
          markStale(gate, entitiesKey);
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
        const line = lineOf(gate, id, base, (shown) => putBlock(queryClient, id, shown));
        if (line.deleted) return;
        line.deleted = true;
        enqueue(queryClient, id, line, entitiesKey, () => erase({ id, name: String(line.shown.name ?? "") })).catch(() => {});
      },
      occurrence: async (piece, scope, values, kind = "edited") => {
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
        const key = pieceKey(piece);
        const line = lineOf(gate, key, itemValues(piece), (shown) => putPiece(queryClient, piece, shown));
        if (line.deleted) return null;
        if (values === null) line.deleted = true;
        else line.shown = { ...line.shown, ...values };
        let answered: EntityRecord | null = null;
        await enqueue(queryClient, key, line, values === null ? entitiesKey : datedRoot, async (write) => {
          answered = (values === null ? await eraseDay({ piece, scope }) : await patchDay({ piece, scope, values, write, kind })).data;
        });
        return answered;
      },
      settled: () => settled(gate),
    };
  }, [queryClient, post, patch, erase, patchDay, eraseDay]);
}
