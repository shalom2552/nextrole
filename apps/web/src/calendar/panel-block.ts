import {
  type BlockTimes,
  blockTimes,
  blockType,
  blockValues,
  type DatedItem,
  datedColor,
  type EntityRecord,
  type EntityValues,
  isOccurrence,
  occurrenceOn,
  opensOn,
  readRecordLinks,
  readReminder,
  type Reminder,
  type RichTextDoc,
  routineDayNotes,
  routineStatus,
  seriesShapeOf,
  type WeekStart,
} from "@nextrole/shared";
import { blockFields, type Placed } from "./api";
import type { BlockEdits, BlockValues } from "./block-draft";
import type { PanelBlock, PanelKey } from "./BlockPanel";
import { pieceKey } from "./layout";
import { type NewBlock, type NewBlockDraft, ruleOf } from "./new-block";

export const startKey = seriesShapeOf(blockType).start.key;

export const routinePartId = (item: DatedItem | undefined) => (item?.routine && item.series !== undefined && item.id !== item.series ? item.id : null);

const colorOf = (record: EntityRecord) => datedColor(blockFields, record);

export function occurrenceTimes(record: EntityRecord, on: string, timeZone: string): BlockTimes | null {
  const values = occurrenceOn(blockType, record.values, on, timeZone);
  return values && blockTimes(values);
}

function ruleAt(record: EntityRecord | undefined, at: string): Reminder | null {
  const rule = record ? readReminder(record.values[startKey]) : null;
  return rule && { ...rule, at };
}

const idOf = (value: unknown) => (typeof value === "string" ? value : null);

type Whole = Omit<BlockValues, "color"> & Pick<PanelBlock, "related">;

const remindOf = (value: unknown) => (typeof value === "number" ? value : null);

function wholeOf(series: EntityRecord | undefined): Whole {
  return {
    links: readRecordLinks(series?.values.links),
    notes: (series?.values.notes as RichTextDoc | null | undefined) ?? null,
    remind: remindOf(series?.values.remind),
    related: series?.related,
  };
}

const routineWhole = (series: EntityRecord | undefined, part: EntityRecord | undefined): Whole => ({
  ...wholeOf(part),
  notes: routineDayNotes(part?.values ?? {}, series?.values ?? {}),
});

export function draftValue(key: PanelKey, value: unknown): Partial<NewBlock> {
  if (key === "notes") return { notes: (value as RichTextDoc | null) ?? null };
  if (key === "remind") return { remind: remindOf(value) };
  if (key === "links") return { links: readRecordLinks(value) };
  return { [key]: idOf(value) };
}

function routineMark(record: EntityRecord | undefined, item: DatedItem | undefined): Pick<PanelBlock, "routine"> {
  const status = record && routineStatus(record.values);
  if (status) return { routine: status };
  return item?.routine ? { routine: "ended" } : {};
}

export function blockOf(record: EntityRecord | undefined, item: DatedItem | undefined, on: string | null, timeZone: string, part?: EntityRecord): PanelBlock | null {
  const drawn = item?.at && item.end ? { start: item.at, end: item.end } : null;
  if (on !== null) {
    const times = drawn ?? (record ? occurrenceTimes(record, on, timeZone) : null);
    const id = record?.id ?? item?.series ?? item?.id;
    if (!times || !id) return null;
    const rule = ruleAt(record, times.start);
    const mark = routineMark(record, item);
    const whole = { ...(mark.routine ? routineWhole(record, part) : wholeOf(record)), ...mark };
    if (item) return { id, key: pieceKey(item), name: item.title, times, color: item.color, rule, ...whole };
    return record ? { id, key: `${id}:${on}`, name: String(record.values.name ?? ""), times, color: colorOf(record), rule, ...whole } : null;
  }
  const times = record ? blockTimes(record.values) : drawn;
  if (record && times) return { id: record.id, key: record.id, name: String(record.values.name ?? ""), times, color: colorOf(record), rule: ruleAt(record, times.start), ...wholeOf(record) };
  if (item && times) return { id: item.id, key: item.id, name: item.title, times, color: item.color, ...wholeOf(undefined) };
  return null;
}

export function repeatingDay(record: EntityRecord | undefined, from: string, timeZone: string, weekStart: WeekStart): string | null {
  const rule = record ? readReminder(record.values[startKey]) : null;
  return rule && rule.repeat !== "never" ? opensOn(rule, from, timeZone, weekStart) : null;
}

type FixedAddress = { on: string | null; day: string | null } | "drop";

interface Address {
  on: string | null;
  placed: Placed;
  today: string;
  timeZone: string;
  weekStart: WeekStart;
}

export function addressFixed(record: EntityRecord | undefined, { on, placed, today, timeZone, weekStart }: Address): FixedAddress | null {
  const rule = record ? readReminder(record.values[startKey]) : null;
  if (!rule) return null;
  if (rule.repeat === "never") return on === null ? null : { on: null, day: null };
  if (on === null) return { on: opensOn(rule, today, timeZone, weekStart), day: null };
  if (!isOccurrence(rule, on, timeZone, weekStart) || placed === "gone") return "drop";
  return placed === "away" ? { on, day: on } : null;
}

export const withSaving = (item: DatedItem, { name, color, times }: BlockEdits): DatedItem => ({
  ...item,
  ...(name !== undefined && { title: name }),
  ...(color !== undefined && { color }),
  ...(times && { at: times.start, end: times.end }),
});

export const baseOf = (block: PanelBlock): EntityValues => ({ name: block.name, color: block.color, links: block.links, ...blockValues(block.times) });

export const panelOf = ({ block }: NewBlockDraft): PanelBlock => ({
  id: null,
  key: block.key,
  name: block.name,
  times: { start: block.start, end: block.end },
  color: block.color,
  links: block.links,
  notes: block.notes,
  remind: block.remind,
  rule: ruleOf(block),
});
