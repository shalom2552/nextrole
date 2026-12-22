import { daysAfter } from "../days.js";
import { type DeclaredFieldKind, type FieldDefinition, type FieldOfKind, isStoredField } from "../entity-types.js";
import type { EntityRecord } from "../fields/entity-values.js";
import { dayOnlyAt, dayTimeAt, readDayTime } from "../fields/day-time.js";
import { dueKey } from "../fields/due.js";
import { readReminder, reminderOf } from "../fields/reminder.js";
import { movedRule, reminderDay } from "../fields/repeat.js";
import { isRecord } from "../parse.js";
import { readDate } from "../read-date.js";
import { wallInstant, zonedDay, zonedInstant, zonedWall } from "../zone.js";
import { parseSalary, salaryText, yearlySalary } from "../fields/salary.js";
import { idsOf, isEmptyValue } from "../fields/values.js";
import { fixedListOf, fixedValueOf, fixedValuesOf } from "../fixed-lists.js";
import type { Option } from "../option-lists/definition.js";
import type { OptionListRef } from "../option-lists/registry.js";
import { type FilterType, localDay } from "./filters.js";
import type { SortDirection } from "./state.js";
import { fields } from "../copy/fields.js";
import { lists } from "../copy/lists.js";

export interface FilterChoice {
  id: string;
  name: string;
  color?: string;
}

export interface ListContext {
  options: (list: OptionListRef) => readonly Option[];
  linked: (field: string) => readonly FilterChoice[];
  pending?: (field: string) => ReadonlySet<string>;
  timeZone?: string;
}

export interface ChosenRecords {
  kept: readonly FilterChoice[];
  pending: readonly string[];
}

export interface GroupHead {
  key: string;
  label: string;
  color?: GroupColor;
  refusesDrops?: true;
  opensAt?: true;
}

export interface ListGrouping {
  groups: (context: ListContext, records: readonly EntityRecord[], sorted: SortDirection | null, today: string) => GroupHead[];
  keysOf: (record: EntityRecord, context: ListContext, today: string) => readonly string[];
  noneLabel: string;
  dropValue: ((key: string | null, was: unknown, context: ListContext) => unknown) | null;
  board?: Pick<ListGrouping, "groups" | "keysOf">;
  byTime?: true;
  several?: true;
}

export interface GroupColor {
  list: OptionListRef;
  color: string;
}

export type SortKey = string | number;

type Reader<K extends DeclaredFieldKind, T> = (value: unknown, field: FieldOfKind<K>, record: EntityRecord, context: ListContext) => T;

interface ListKind<K extends DeclaredFieldKind> {
  text: Reader<K, string> | null;
  sortKey: Reader<K, SortKey | null> | null;
  sortable?: (field: FieldOfKind<K>) => boolean;
  tiesByCreated?: true;
  filter: FilterType | null;
  filterValue?: Reader<K, unknown>;
  filterHint?: string;
  options?: (field: FieldOfKind<K>, context: ListContext) => readonly FilterChoice[];
  grouping: ((field: FieldOfKind<K>) => ListGrouping) | null;
  column: boolean;
}

export const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

const asText = (value: unknown) => (typeof value === "string" ? value : "");

const instantKey = (value: unknown) => {
  const time = typeof value === "string" ? Date.parse(value) : Number.NaN;
  return Number.isNaN(time) ? null : time;
};

const textKey = (value: unknown) => (typeof value === "string" && value !== "" ? value : null);

const linkedIds = (record: EntityRecord, key: string) => idsOf(record.values[key]).filter((id) => record.related?.[id] !== undefined);

const optionOf = (context: ListContext, list: OptionListRef, id: unknown) => context.options(list).find((option) => option.id === id);

const noValueOf = (field: FieldDefinition) => field.noValue ?? lists.state.noValue(field.label);

const optionsOf = (field: FieldOfKind<"singleOption" | "multiOption">, context: ListContext) => context.options(field.list).toSorted((a, b) => a.position - b.position);

const byOption = (field: FieldOfKind<"singleOption" | "multiOption">): ListGrouping => ({
  dropValue: field.kind === "singleOption" ? (key) => key : null,
  ...(field.kind === "multiOption" && { several: true as const }),
  groups: (context) => optionsOf(field, context).map((option) => ({ key: option.id, label: option.name, color: { list: field.list, color: option.color } })),
  keysOf: (record) => idsOf(record.values[field.key]),
  noneLabel: noValueOf(field),
});

const checkedKey = "checked";

const byChecked = (field: FieldOfKind<"checkbox">): ListGrouping => ({
  groups: () => [{ key: checkedKey, label: lists.filter.checked }],
  keysOf: (record) => (record.values[field.key] === true ? [checkedKey] : []),
  noneLabel: lists.filter.notChecked,
  dropValue: (key) => key === checkedKey,
});

const byFixedValue = (field: FieldOfKind<"fixedOption">): ListGrouping => ({
  groups: () => fixedValuesOf(field).map((entry) => ({ key: entry.value, label: entry.label })),
  keysOf: (record) => {
    const value = record.values[field.key];
    return fixedValueOf(fixedListOf(field.fixedList), value) ? [value as string] : [];
  },
  noneLabel: noValueOf(field),
  dropValue: null,
});

const byName = (a: FilterChoice, b: FilterChoice) => collator.compare(a.name, b.name) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

export function linkedRecordsOf(records: readonly EntityRecord[]): ListContext["linked"] {
  const byField = new Map<string, readonly FilterChoice[]>();
  return (field) => {
    const known = byField.get(field);
    if (known) return known;
    const named = new Map<string, FilterChoice>();
    for (const record of records) for (const id of linkedIds(record, field)) if (!named.has(id)) named.set(id, { id, name: record.related?.[id]?.oneLine ?? "" });
    const linked = [...named.values()].toSorted(byName);
    byField.set(field, linked);
    return linked;
  };
}

export function withChosen(context: ListContext, chosen: ReadonlyMap<string, ChosenRecords>): ListContext {
  if (chosen.size === 0) return context;
  const linkedCache = new Map<string, readonly FilterChoice[]>();
  const pendingCache = new Map<string, ReadonlySet<string>>();
  return {
    ...context,
    linked: (field) => {
      const known = linkedCache.get(field) ?? [...context.linked(field), ...(chosen.get(field)?.kept ?? [])].toSorted(byName);
      linkedCache.set(field, known);
      return known;
    },
    pending: (field) => {
      const known = pendingCache.get(field) ?? new Set(chosen.get(field)?.pending);
      pendingCache.set(field, known);
      return known;
    },
  };
}

const byRecord = (field: FieldOfKind<"relation">): ListGrouping => ({
  groups: (context, records, sorted) => {
    const shown = new Set(records.flatMap((record) => linkedIds(record, field.key)));
    const linked = context
      .linked(field.key)
      .filter((choice) => shown.has(choice.id))
      .map((choice) => ({ key: choice.id, label: choice.name }));
    return sorted === "desc" ? linked.toReversed() : linked;
  },
  keysOf: (record) => linkedIds(record, field.key),
  ...(field.several && { several: true as const }),
  noneLabel: noValueOf(field),
  dropValue: null,
});

export const beforeGroupKey = "~before";
export const afterGroupKey = "~after";
const boardReach = 3;

const dayLabel = (day: string, today: string) => readDate(day, today, { weekday: false });

export function dayGroupLabel(key: string, today: string): string {
  if (key === beforeGroupKey) return lists.state.beforeDay(dayLabel(daysAfter(today, -boardReach), today));
  if (key === afterGroupKey) return lists.state.afterDay(dayLabel(daysAfter(today, boardReach), today));
  return dayLabel(key, today);
}

const boardDays = (today: string) => Array.from({ length: boardReach * 2 + 1 }, (_, index) => daysAfter(today, index - boardReach));

export const byDay = (noneLabel: string, read: (record: EntityRecord) => unknown, dropValue: ListGrouping["dropValue"] = null): ListGrouping => {
  const dayOf = (record: EntityRecord, context: ListContext) => localDay(read(record), context.timeZone);
  return {
    groups: (context, records, sorted, today) =>
      [...new Set(records.flatMap((record) => dayOf(record, context) ?? []))].toSorted((a, b) => (a < b === (sorted === "asc") ? -1 : 1)).map((key) => ({ key, label: dayGroupLabel(key, today) })),
    keysOf: (record, context) => {
      const day = dayOf(record, context);
      return day ? [day] : [];
    },
    noneLabel,
    dropValue,
    byTime: true,
    ...(dropValue && {
      board: {
        groups: (_context, _records, _sorted, today) => [
          { key: beforeGroupKey, label: dayGroupLabel(beforeGroupKey, today), refusesDrops: true },
          ...boardDays(today).map((key) => ({ key, label: dayGroupLabel(key, today), ...(key === today && { opensAt: true as const }) })),
          { key: afterGroupKey, label: dayGroupLabel(afterGroupKey, today), refusesDrops: true },
        ],
        keysOf: (record, context, today) => {
          const day = dayOf(record, context);
          if (!day) return [];
          return [day < daysAfter(today, -boardReach) ? beforeGroupKey : day > daysAfter(today, boardReach) ? afterGroupKey : day];
        },
      },
    }),
  };
};

const zoneOf = (context: ListContext) => context.timeZone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;

function sameClockOn(at: string, day: string, zone: string): string {
  const wall = zonedWall(at, zone);
  const withinMinute = Date.parse(at) - Date.parse(wallInstant(wall.day, wall.minutes, zone));
  return new Date(Date.parse(wallInstant(day, wall.minutes, zone)) + withinMinute).toISOString();
}

const dateDrop =
  (field: FieldOfKind<"date">): ListGrouping["dropValue"] =>
  (key, was, context) =>
    key === null ? null : moveDateValue(field, was, { day: key }, zoneOf(context));

const dayTimeDrop =
  (field: FieldOfKind<"followUp" | "reminder">): ListGrouping["dropValue"] =>
  (key, was, context) =>
    key === null ? null : moveDateValue(field, was, { day: key }, zoneOf(context));

export type DateMoveTarget = { day: string } | { at: string };

export function moveDateValue(field: FieldDefinition, was: unknown, target: DateMoveTarget, timeZone: string): unknown {
  if (!isStoredField(field)) return was;
  if (field.kind === "date") {
    if ("at" in target) return field.time ? target.at : zonedDay(new Date(target.at), timeZone);
    if (!field.time) return target.day;
    return typeof was === "string" && !Number.isNaN(Date.parse(was)) ? sameClockOn(was, target.day, timeZone) : zonedInstant(target.day, "00:00", timeZone);
  }
  if (field.kind === "followUp" || field.kind === "reminder") {
    const when = readDayTime(was);
    const to = "at" in target ? { at: target.at, timed: true } : when?.timed ? { at: sameClockOn(when.at, target.day, timeZone), timed: true } : { at: dayOnlyAt(target.day), timed: false };
    if (field.kind === "followUp") return { ...(isRecord(was) ? was : {}), ...to };
    const rule = readReminder(was);
    return rule ? movedRule(rule, reminderDay(rule, timeZone), to, timeZone) : reminderOf(to, "never");
  }
  return was;
}

const optionNames = (value: unknown, list: OptionListRef, context: ListContext) =>
  idsOf(value)
    .map((id) => optionOf(context, list, id)?.name ?? "")
    .join("\n");

export function docText(node: unknown, mentionMark = ""): string {
  if (typeof node !== "object" || node === null) return "";
  const { type, text, attrs, content } = node as { type?: unknown; text?: unknown; attrs?: { label?: unknown }; content?: unknown };
  if (type === "text") return asText(text);
  if (type === "mention") return `${mentionMark}${asText(attrs?.label)}`;
  if (type === "hardBreak") return "\n";
  if (!Array.isArray(content)) return "";
  return `${content.map((child) => docText(child, mentionMark)).join("")}\n`;
}

const relatedNames = (value: unknown, _field: FieldDefinition, record: EntityRecord) =>
  idsOf(value)
    .map((id) => record.related?.[id]?.oneLine ?? "")
    .join("\n");

const linkedFilter = {
  filter: "options",
  filterValue: (_value: unknown, field: FieldDefinition, record: EntityRecord) => linkedIds(record, field.key),
  options: (field: FieldDefinition, context: ListContext) => context.linked(field.key),
} as const;

const textKind: ListKind<"text" | "longText" | "url" | "email" | "phone"> = {
  text: asText,
  sortKey: textKey,
  filter: null,
  grouping: null,
  column: true,
};

const atKind: ListKind<"followUp" | "reminder"> = {
  text: null,
  sortKey: (value, _field, _record, context) => {
    const when = readDayTime(value);
    return when && dueKey(when, context.timeZone);
  },
  tiesByCreated: true,
  filter: "date",
  filterValue: dayTimeAt,
  grouping: (field) => byDay(noValueOf(field), (record) => dayTimeAt(record.values[field.key]), isStoredField(field) ? dayTimeDrop(field) : null),
  column: true,
};

const listKinds: { [K in DeclaredFieldKind]: ListKind<K> } = {
  text: textKind,
  longText: textKind,
  url: textKind,
  email: textKind,
  phone: textKind,
  richText: { text: (value) => docText(value), sortKey: null, filter: null, grouping: null, column: false },
  number: {
    text: null,
    sortKey: (value) => (typeof value === "number" && Number.isFinite(value) ? value : null),
    filter: "number",
    grouping: null,
    column: true,
  },
  date: {
    text: null,
    sortKey: instantKey,
    filter: "date",
    grouping: (field) => byDay(noValueOf(field), (record) => record.values[field.key], isStoredField(field) ? dateDrop(field) : null),
    column: true,
  },
  checkbox: { text: null, sortKey: null, filter: "checkbox", grouping: byChecked, column: true },
  singleOption: {
    text: (value, field, _record, context) => optionNames(value, field.list, context),
    sortKey: (value, field, _record, context) => optionOf(context, field.list, value)?.position ?? null,
    filter: "options",
    options: optionsOf,
    grouping: byOption,
    column: true,
  },
  multiOption: {
    text: (value, field, _record, context) => optionNames(value, field.list, context),
    sortKey: null,
    filter: "options",
    options: optionsOf,
    grouping: byOption,
    column: true,
  },
  relation: {
    text: relatedNames,
    sortKey: (value, _field, record) => textKey(typeof value === "string" ? record.related?.[value]?.oneLine : null),
    sortable: (field) => !field.several,
    ...linkedFilter,
    grouping: byRecord,
    column: true,
  },
  recordLinks: { text: relatedNames, sortKey: null, ...linkedFilter, grouping: null, column: true },
  salary: { text: null, sortKey: yearlySalary, filter: "number", filterValue: yearlySalary, filterHint: lists.filter.salaryHint, grouping: null, column: true },
  followUp: atKind,
  reminder: atKind,
  fixedOption: {
    text: (value, field) => fixedValueOf(fixedListOf(field.fixedList), value)?.label ?? "",
    sortKey: (value, field) => {
      const index = fixedListOf(field.fixedList).values.findIndex((entry) => entry.value === value);
      return index === -1 ? null : index;
    },
    filter: "fixed",
    grouping: byFixedValue,
    column: true,
  },
};

export function listKindOf(field: FieldDefinition): ListKind<DeclaredFieldKind> {
  return listKinds[field.kind] as ListKind<DeclaredFieldKind>;
}

function plainText(value: unknown, field: FieldDefinition): string {
  if (isEmptyValue(value)) return "";
  if (field.kind === "checkbox") return fields.yes;
  if (field.kind === "salary") {
    const salary = parseSalary(field.label, value);
    return salary.ok && salary.value ? salaryText(salary.value, "en-US") : "";
  }
  if (field.kind === "followUp" || field.kind === "reminder") return dayTimeAt(value) ?? "";
  return String(value);
}

export function fieldText(field: FieldDefinition, record: EntityRecord, context: ListContext): string {
  const value = record.values[field.key];
  const { text } = listKindOf(field);
  return text ? text(value, field, record, context) : plainText(value, field);
}
