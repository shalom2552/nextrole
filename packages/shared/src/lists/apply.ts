import type { EntityRecord } from "../fields/entity-values.js";
import { fixedListOf } from "../fixed-lists.js";
import { columnFields } from "./columns.js";
import { boardGroup, calendarField as calendarFieldOf, canBeBoard, canBeCalendar, groupingFor, isTimedCalendarField, type ListField, openingSort } from "./fields.js";
import { filterMatcher, type ListFilter } from "./filters.js";
import { groupRecords, type ListGroup, noneGroupKey } from "./groups.js";
import { inOrder } from "./keys.js";
import { collator, type ListContext, type SortKey } from "./kinds.js";
import { isSameSetting, type ListSort, type ListState } from "./state.js";

export interface ListResult {
  total: number;
  records: readonly EntityRecord[];
  groups: readonly ListGroup[];
}

const unaccented: Record<string, string> = { æ: "ae", œ: "oe", ø: "o", ł: "l", đ: "d", ð: "d", þ: "th", ß: "ss", ı: "i", ħ: "h" };

const unaccentedLetter = new RegExp(`[${Object.keys(unaccented).join("")}]`, "g");

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(unaccentedLetter, (letter) => unaccented[letter] ?? letter);

const titleOf = (fields: readonly ListField[]) => fields.find((field) => field.title);

const haystacks = new WeakMap<ListContext["options"], WeakMap<readonly ListField[], WeakMap<EntityRecord, string>>>();

function haystackOf(record: EntityRecord, fields: readonly ListField[], context: ListContext): string {
  let byFields = haystacks.get(context.options);
  if (!byFields) {
    byFields = new WeakMap();
    haystacks.set(context.options, byFields);
  }
  let byRecord = byFields.get(fields);
  if (!byRecord) {
    byRecord = new WeakMap();
    byFields.set(fields, byRecord);
  }
  let haystack = byRecord.get(record);
  if (haystack === undefined) {
    haystack = fold(fields.map((field) => field.text?.(record, context) ?? "").join("\n"));
    byRecord.set(record, haystack);
  }
  return haystack;
}

const searchWords = (search: string) => fold(search).split(/\s+/).filter(Boolean);

export function textSearch(search: string): ((text: string) => boolean) | null {
  const words = searchWords(search);
  if (words.length === 0) return null;
  return (text) => {
    const haystack = fold(text);
    return words.every((word) => haystack.includes(word));
  };
}

function searched(records: readonly EntityRecord[], search: string, fields: readonly ListField[], context: ListContext) {
  const words = searchWords(search);
  if (words.length === 0) return records;
  return records.filter((record) => {
    const haystack = haystackOf(record, fields, context);
    return words.every((word) => haystack.includes(word));
  });
}

function compareKeys(a: SortKey, b: SortKey): number {
  return typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b));
}

interface Keyed {
  record: EntityRecord;
  key: SortKey | null;
  title: string;
}

function sortOrder(sort: ListSort, fields: readonly ListField[], context: ListContext) {
  const field = fields.find((candidate) => candidate.key === sort.field);
  const title = titleOf(fields)?.sortKey;
  const sign = sort.direction === "asc" ? 1 : -1;
  const keyed = (record: EntityRecord): Keyed => ({ record, key: field?.sortKey?.(record, context) ?? null, title: String(title?.(record, context) ?? "") });
  const tie = field?.tiesByCreated ? (a: Keyed, b: Keyed) => Date.parse(a.record.createdAt) - Date.parse(b.record.createdAt) : (a: Keyed, b: Keyed) => collator.compare(a.title, b.title);
  const sinks = field?.sinks;
  const compare = (a: Keyed, b: Keyed) => {
    const sunk = sinks ? Number(sinks(a.record)) - Number(sinks(b.record)) : 0;
    if (sunk !== 0) return sunk;
    if (a.key === null || b.key === null) {
      if (a.key !== b.key) return a.key === null ? 1 : -1;
    } else {
      const order = compareKeys(a.key, b.key);
      if (order !== 0) return sign * order;
    }
    return tie(a, b) || (a.record.id < b.record.id ? -1 : a.record.id > b.record.id ? 1 : 0);
  };
  return { keyed, compare };
}

function sorted(records: readonly EntityRecord[], sort: ListSort, fields: readonly ListField[], context: ListContext) {
  const { keyed, compare } = sortOrder(sort, fields, context);
  return records
    .map(keyed)
    .sort(compare)
    .map(({ record }) => record);
}

export function recordOrder(sort: ListSort, fields: readonly ListField[], context: ListContext): (a: EntityRecord, b: EntityRecord) => number {
  const { keyed, compare } = sortOrder(sort, fields, context);
  return (a, b) => compare(keyed(a), keyed(b));
}

function filtered(records: readonly EntityRecord[], filters: readonly ListFilter[], fields: readonly ListField[], context: ListContext, today: string) {
  if (filters.length === 0) return records;
  const tests = filters.map((filter) => ({ matches: filterMatcher(filter, today, context.timeZone), read: fields.find((field) => field.key === filter.field)?.filterValue }));
  return records.filter((record) => tests.every(({ matches, read }) => matches(read?.(record, context))));
}

function cleanFilter(filter: ListFilter, field: ListField | undefined, context: ListContext): ListFilter | null {
  if (field?.filter !== filter.type) return null;
  if (filter.type === "fixed" && field.field?.kind === "fixedOption") {
    const held = new Set(fixedListOf(field.field.fixedList).values.map((entry) => entry.value));
    const values = filter.values.filter((value) => held.has(value));
    return values.length === filter.values.length ? filter : values.length > 0 ? { ...filter, values } : null;
  }
  if (filter.type !== "options" || !field.options) return filter;
  const offered = new Set(field.options(context).map((option) => option.id));
  const pending = context.pending?.(field.key);
  const ids = filter.ids.filter((id) => offered.has(id) || pending?.has(id));
  if (ids.length === filter.ids.length) return filter;
  return ids.length > 0 || filter.empty ? { ...filter, ids } : null;
}

export function resolveListState(state: ListState, fields: readonly ListField[], context: ListContext, today: string): ListState {
  const fieldOf = (key: string) => fields.find((field) => field.key === key);
  const cleaned = state.filters.flatMap((filter) => cleanFilter(filter, fieldOf(filter.field), context) ?? []);
  const filters = cleaned.length === state.filters.length && cleaned.every((filter, index) => filter === state.filters[index]) ? state.filters : cleaned;
  const opening = openingSort(fields);
  const sort = fieldOf(state.sort.field)?.sortKey || !opening ? state.sort : opening;
  const viewType = (state.viewType === "kanban" && !canBeBoard(fields)) || (state.viewType === "calendar" && !canBeCalendar(fields)) ? "table" : state.viewType;
  const group = viewType === "kanban" ? boardGroup(fields, state.group) : state.group !== null && fieldOf(state.group)?.grouping ? state.group : null;
  const fieldOrder = columnFields(fields).map((field) => field.key);
  const columns = state.columns && inOrder(state.columns, fieldOrder);
  const grouping = group === null || (state.group !== null && group !== state.group) ? null : groupingFor(fieldOf(group), viewType);
  const groupOrder = grouping ? [...grouping.groups(context, [], null, today).map((one) => one.key), noneGroupKey] : [];
  const hiddenColumns = inOrder(state.hiddenColumns, groupOrder);
  const cardFields = state.cardFields && inOrder(state.cardFields, fieldOrder);
  const calendarField = viewType === "calendar" ? calendarFieldOf(fields, state.calendarField) : state.calendarField;
  const calendarMode = viewType === "calendar" && !isTimedCalendarField(calendarField === null ? undefined : fieldOf(calendarField)) ? "month" : state.calendarMode;
  if (
    filters === state.filters &&
    sort === state.sort &&
    viewType === state.viewType &&
    group === state.group &&
    isSameSetting(columns, state.columns) &&
    isSameSetting(hiddenColumns, state.hiddenColumns) &&
    isSameSetting(cardFields, state.cardFields) &&
    calendarField === state.calendarField &&
    calendarMode === state.calendarMode
  )
    return state;
  return { ...state, filters, sort, viewType, group, columns, hiddenColumns, cardFields, calendarField, calendarMode };
}

export function applyListState(records: readonly EntityRecord[], state: ListState, fields: readonly ListField[], context: ListContext, today: string): ListResult {
  const { search, filters, sort, group, viewType, calendarField } = resolveListState(state, fields, context, today);
  const effectiveSort = viewType === "calendar" && calendarField !== null ? { field: calendarField, direction: "asc" as const } : sort;
  const shown = sorted(filtered(searched(records, search, fields, context), filters, fields, context, today), effectiveSort, fields, context);
  const grouping =
    viewType === "calendar" || group === null
      ? null
      : groupingFor(
          fields.find((field) => field.key === group),
          viewType,
        );
  const groups = groupRecords(shown, grouping, context, effectiveSort.field === group ? effectiveSort.direction : null, today);
  return { total: records.length, records: grouping ? [...new Set(groups.flatMap((one) => one.rows))] : shown, groups };
}
