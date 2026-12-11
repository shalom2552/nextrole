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
  isBlockItem,
  resolveEntityType,
  type TodayAsked,
  todayQuery,
  type UndatedTask,
  undatedPath,
  type Written,
} from "@nextrole/shared";
import { type QueryClient, type QueryKey, queryOptions, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { apiRequest } from "../api/client";
import { entitiesKey, searchKey } from "../api/keys";
import { focusMainColumnIfLost } from "../components/page-scroller";
import { cacheRecord, recordKey } from "../entities/api";
import { showErrorToast, useUndoableMutation } from "../undo/undo";

const weekFresh = 60_000;

const datedRoot = [...entitiesKey, "dated"];

export const datedKey = (range: DatedRange) => [...datedRoot, range.from, range.to, range.timeZone];

export interface DatedWeek extends DatedAnswer {
  range: DatedRange;
}

const datedOptions = (range: DatedRange) =>
  queryOptions({ queryKey: datedKey(range), queryFn: async (): Promise<DatedWeek> => ({ ...(await apiRequest<DatedAnswer>(datedQuery(range))), range }), staleTime: weekFresh });

export const useBesideDated = (range: DatedRange, drawn: boolean) => useQuery({ ...datedOptions(range), enabled: (query) => drawn && query.state.data === undefined });

export function useDated(range: DatedRange, ahead: readonly DatedRange[] = []) {
  const queryClient = useQueryClient();
  const query = useQuery(datedOptions(range));
  const loaded = query.data !== undefined;
  useEffect(() => {
    if (!loaded || gateOf(queryClient).holds > 0) return;
    for (const next of ahead) void queryClient.prefetchQuery(datedOptions(next));
  }, [loaded, ahead, queryClient]);
  return query;
}

const blocksPath = `/api/entities/${blockType.slug}`;

const blockFields = datedFieldsOf(resolveEntityType(blockType, []));

export const itemValues = (item: DatedItem): EntityValues => ({ name: item.title, color: item.color, ...(item.at && item.end ? blockValues({ start: item.at, end: item.end }) : {}) });

function putBlock(queryClient: QueryClient, id: string, values: EntityValues | null) {
  for (const [key, week] of queryClient.getQueriesData<DatedWeek>({ queryKey: datedRoot })) {
    if (!week) continue;
    const kept = week.items.filter((item) => !isBlockItem(item, id));
    const drawn = values ? datedItemsOf(blockFields, { id, values }, week.range).map((item) => ({ ...item, title: entityTitle(blockType, { values }) })) : [];
    queryClient.setQueryData<DatedWeek>(key, { ...week, items: [...kept, ...drawn] });
  }
}

function marked<Item extends Ticked>(item: Item, done: boolean): Item {
  const { done: _, ...open } = item;
  return (done ? { ...open, done: true as const } : open) as Item;
}

async function markDated(queryClient: QueryClient, type: string, id: string, done: boolean) {
  await queryClient.cancelQueries({ queryKey: datedRoot });
  for (const [key, week] of queryClient.getQueriesData<DatedWeek>({ queryKey: datedRoot })) {
    if (!week?.items.some((item) => item.type === type && item.id === id)) continue;
    const items = week.items.map((item) => (item.type !== type || item.id !== id ? item : marked(item, done)));
    queryClient.setQueryData<DatedWeek>(key, { ...week, items });
  }
}

interface Ticked {
  type: string;
  id: string;
  done?: true;
}

interface Cut<Item extends Ticked> {
  items: Item[];
  total: number;
}

const todayRoot = [...entitiesKey, "today"];
const undatedRoot = [...entitiesKey, "undated"];
const cutRoots = [todayRoot, undatedRoot];

export const todayRowKey = (item: DatedItem) => `${item.type}:${item.id}:${item.at ?? ""}`;
const undatedKey = (item: UndatedTask) => `${item.type}:${item.id}`;

export function keptTicks<Item extends Ticked>(answer: Cut<Item>, before: Cut<Item> | undefined, keyOf: (item: Item) => string): Cut<Item> {
  const keys = new Set(answer.items.map(keyOf));
  const items = [...answer.items];
  let kept = 0;
  for (const [at, item] of (before?.items ?? []).entries()) {
    if (!item.done || keys.has(keyOf(item))) continue;
    items.splice(Math.min(at, items.length), 0, item);
    kept += 1;
  }
  return { items, total: answer.total + kept };
}

function useKeptCut<Item extends Ticked>(queryKey: QueryKey, path: string, keyOf: (item: Item) => string, enabled = true) {
  const queryClient = useQueryClient();
  return useQuery({ queryKey, queryFn: async () => keptTicks(await apiRequest<Cut<Item>>(path), queryClient.getQueryData<Cut<Item>>(queryKey), keyOf), enabled });
}

export const useTodayCut = (asked: TodayAsked) => useKeptCut<DatedItem>([...todayRoot, asked], todayQuery(asked), todayRowKey);

export const useUndated = (enabled: boolean) => useKeptCut<UndatedTask>(undatedRoot, undatedPath, undatedKey, enabled);

function useTicksForgotten(root: QueryKey) {
  const queryClient = useQueryClient();
  useEffect(
    () => () => {
      queryClient.setQueriesData<Cut<Ticked>>({ queryKey: root }, (cut) => cut && { items: cut.items.filter((item) => !item.done), total: cut.total - cut.items.filter((item) => item.done).length });
    },
    [queryClient, root],
  );
}

export const useTodayTicksForgotten = () => useTicksForgotten(todayRoot);

export const useUndatedTicksForgotten = () => useTicksForgotten(undatedRoot);

export async function markTicked(queryClient: QueryClient, type: string, id: string, done: boolean) {
  await Promise.all([
    markDated(queryClient, type, id, done),
    ...cutRoots.map(async (root) => {
      await queryClient.cancelQueries({ queryKey: root });
      queryClient.setQueriesData<Cut<Ticked>>({ queryKey: root }, (cut) => cut && { ...cut, items: cut.items.map((item) => (item.type === type && item.id === id ? marked(item, done) : item)) });
    }),
  ]);
}

export const tickedAgain = (queryClient: QueryClient) => Promise.all([datedRoot, ...cutRoots].map((queryKey) => queryClient.invalidateQueries({ queryKey })));

interface Line {
  writes: number;
  pending: number;
  queue: Promise<unknown>;
  confirmed: EntityValues;
  shown: EntityValues;
  deleted: boolean;
}

interface Gate {
  holds: number;
  stale: QueryKey | null;
  lines: Map<string, Line>;
}

const gates = new WeakMap<QueryClient, Gate>();

function gateOf(queryClient: QueryClient): Gate {
  const known = gates.get(queryClient);
  if (known) return known;
  const gate: Gate = { holds: 0, stale: null, lines: new Map() };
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
    const stale = gate.stale;
    if (gate.holds > 0 || !stale) return;
    gate.stale = null;
    void queryClient.invalidateQueries({ queryKey: stale });
  };
}

function lineOf(gate: Gate, id: string, base: EntityValues): Line {
  const known = gate.lines.get(id);
  if (known) return known;
  const line: Line = { writes: 0, pending: 0, queue: Promise.resolve(), confirmed: base, shown: base, deleted: false };
  gate.lines.set(id, line);
  return line;
}

function draw(queryClient: QueryClient, id: string, line: Line) {
  void queryClient.cancelQueries({ queryKey: datedRoot }).then(() => putBlock(queryClient, id, line.deleted ? null : line.shown));
}

async function enqueue(queryClient: QueryClient, id: string, line: Line, stale: QueryKey, send: (write: number) => Promise<unknown>): Promise<void> {
  const gate = gateOf(queryClient);
  const release = hold(queryClient);
  const write = ++line.writes;
  const outranked = () => line.deleted && write !== line.writes;
  line.pending += 1;
  const sent = line.queue.then(() => (outranked() ? null : send(write)));
  line.queue = sent.catch(() => {});
  draw(queryClient, id, line);
  try {
    await sent;
  } catch (error) {
    if (outranked()) return;
    if (write === line.writes) {
      line.shown = line.confirmed;
      line.deleted = false;
      draw(queryClient, id, line);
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

export interface BlockWrites {
  create: (values: EntityValues) => Promise<EntityRecord>;
  save: (id: string, values: EntityValues, base: EntityValues) => Promise<void>;
  place: (item: DatedItem, times: BlockTimes) => void;
  pause: () => () => void;
  remove: (id: string, base: EntityValues) => void;
}

export function useBlockWrites(): BlockWrites {
  const queryClient = useQueryClient();
  const { mutateAsync: post } = useUndoableMutation({
    mutationFn: (values: EntityValues) => apiRequest<Written<EntityRecord>>(blocksPath, { method: "POST", body: values }),
    toastLabel: () => null,
    cache: (client, record) => cacheAnswer(client, record, 0),
    refetch: [],
  });
  const { mutateAsync: patch } = useUndoableMutation({
    mutationFn: ({ id, values }: { id: string; values: EntityValues; write: number }) => apiRequest<Written<EntityRecord>>(`${blocksPath}/${id}`, { method: "PATCH", body: values }),
    toastLabel: () => null,
    cache: (client, record, { values, write }) => cacheAnswer(client, record, write, values),
    refetch: [searchKey],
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
    refetch: [],
  });

  return useMemo<BlockWrites>(() => {
    const gate = gateOf(queryClient);
    const save = async (id: string, values: EntityValues, base: EntityValues) => {
      const line = lineOf(gate, id, base);
      if (line.deleted) return;
      line.shown = { ...line.shown, ...values };
      await enqueue(queryClient, id, line, datedRoot, (write) => patch({ id, values, write }));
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
        save(item.id, moved ? blockValues(times) : { end: times.end }, itemValues(item)).catch((error: unknown) =>
          showErrorToast(error, moved ? copy.records.blocks.moveError(item.title) : copy.records.blocks.timeError(item.title)),
        );
      },
      pause: () => hold(queryClient),
      remove: (id, base) => {
        const line = lineOf(gate, id, base);
        if (line.deleted) return;
        line.deleted = true;
        enqueue(queryClient, id, line, entitiesKey, () => erase({ id, name: String(line.shown.name ?? "") })).catch(() => {});
      },
    };
  }, [queryClient, post, patch, erase]);
}
