import { type EntityRecord, type EntityType, readReminder, type ViewCut } from "@nextrole/shared";
import type { QueryClient } from "@tanstack/react-query";
import { pendingTicks, tickKey } from "./pending-ticks";
import { datedRoot, entitiesKey, openTasksRoot, todayRoot, undatedRoot, viewCutRoot } from "./keys";

export interface Ticked {
  type: string;
  id: string;
  field?: string;
  done?: true;
  rule?: { at: string };
}

export function marked<Item extends Ticked>(item: Item, done: boolean): Item {
  const { done: _, ...open } = item;
  return (done ? { ...open, done: true as const } : open) as Item;
}

function markDone(queryClient: QueryClient, type: EntityType, record: EntityRecord) {
  const rule = type.done;
  if (!rule) return;
  const done = rule.is(record.values);
  const dated = new Set(type.fields.flatMap((field) => (field.kind === "reminder" ? [field.key] : [])));
  const hit = (item: Ticked) => item.type === type.slug && item.id === record.id && (item.field === undefined || dated.has(item.field));
  const moved = (item: Ticked) => item.rule !== undefined && item.field !== undefined && readReminder(record.values[item.field])?.at !== item.rule.at;
  const doneOf = (item: Ticked) => done || moved(item);
  for (const root of [datedRoot, todayRoot, undatedRoot, openTasksRoot]) {
    queryClient.setQueriesData<{ items: Ticked[] }>({ queryKey: root }, (data) => {
      if (!data?.items.some((item) => hit(item) && (item.done === true) !== doneOf(item))) return undefined;
      return { ...data, items: data.items.map((item) => (hit(item) ? marked(item, doneOf(item)) : item)) };
    });
  }
}

const isDependents = (key: readonly unknown[], type: EntityType) => key.length === 4 && key[0] === entitiesKey[0] && key[3] === type.slug;

export function putCopies(queryClient: QueryClient, type: EntityType, record: EntityRecord, onto: (cached: EntityRecord) => EntityRecord) {
  markDone(queryClient, type, record);
  const swap = (rows: readonly EntityRecord[]) => rows.map((row) => (row.id === record.id ? onto(row) : row));
  queryClient.setQueriesData<ViewCut>({ queryKey: viewCutRoot }, (cut) => {
    if (cut?.view.entityType !== type.slug || !cut.groups.some((group) => group.rows.some((row) => row.id === record.id))) return undefined;
    return { ...cut, groups: cut.groups.map((group) => ({ ...group, rows: swap(group.rows) })) };
  });
  queryClient.setQueriesData<EntityRecord[]>({ predicate: (query) => isDependents(query.queryKey, type) }, (rows) => (rows?.some((row) => row.id === record.id) ? swap(rows) : undefined));
}

export function keptTicks<Item extends Ticked>(
  queryClient: QueryClient,
  answer: readonly Item[],
  before: readonly Item[] | undefined,
  keyOf: (item: Item) => string,
  keeps: (item: Item) => boolean = () => true,
): { items: Item[]; kept: Item[] } {
  const pending = pendingTicks(queryClient);
  const keys = new Set(answer.map(keyOf));
  const items = [...answer];
  const kept: Item[] = [];
  for (const [at, item] of (before ?? []).entries()) {
    const ticked = item.done === true || pending.get(tickKey(item.type, item.id)) === true;
    if (!ticked || keys.has(keyOf(item)) || !keeps(item)) continue;
    const held = marked(item, true);
    items.splice(Math.min(at, items.length), 0, held);
    kept.push(held);
  }
  return { items, kept };
}
