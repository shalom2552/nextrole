import type { EntityRecord } from "../fields/entity-values.js";
import type { ListField } from "./fields.js";
import { type ListFilter, matchesFilter } from "./filters.js";
import { groupRecords, type ListGroup } from "./groups.js";
import type { ListContext, SortKey } from "./kinds.js";
import { isSameSetting, type ListSort, type ListState } from "./state.js";

export interface ListResult {
  // Before search and filters, to tell "none yet" from "no matches".
  total: number;
  // Each matched record once, in the order first shown, though a record may be a row in several groups.
  records: readonly EntityRecord[];
  groups: readonly ListGroup[];
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

// Letters that decomposition leaves whole, so "soren" finds "Søren" as "zurich" finds "Zürich".
const unaccented: Record<string, string> = { æ: "ae", œ: "oe", ø: "o", ł: "l", đ: "d", ð: "d", þ: "th", ß: "ss", ı: "i", ħ: "h" };

const unaccentedLetter = new RegExp(`[${Object.keys(unaccented).join("")}]`, "g");

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(unaccentedLetter, (letter) => unaccented[letter] ?? letter);

const titleOf = (fields: readonly ListField[]) => fields.find((field) => field.title);

// Option names live outside the record, so the text is cached per context and field list as well as per record.
const haystacks = new WeakMap<ListContext, WeakMap<readonly ListField[], WeakMap<EntityRecord, string>>>();

function haystackOf(record: EntityRecord, fields: readonly ListField[], context: ListContext): string {
  let byFields = haystacks.get(context);
  if (!byFields) {
    byFields = new WeakMap();
    haystacks.set(context, byFields);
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

function searched(records: readonly EntityRecord[], search: string, fields: readonly ListField[], context: ListContext) {
  const words = fold(search).split(/\s+/).filter(Boolean);
  if (words.length === 0) return records;
  return records.filter((record) => {
    const haystack = haystackOf(record, fields, context);
    return words.every((word) => haystack.includes(word));
  });
}

function compareKeys(a: SortKey, b: SortKey): number {
  return typeof a === "number" && typeof b === "number" ? a - b : collator.compare(String(a), String(b));
}

function sorted(records: readonly EntityRecord[], sort: ListSort, fields: readonly ListField[], context: ListContext) {
  const field = fields.find((candidate) => candidate.key === sort.field);
  const title = titleOf(fields)?.sortKey;
  const sign = sort.direction === "asc" ? 1 : -1;
  const keyed = records.map((record) => ({
    record,
    key: field?.sortKey?.(record, context) ?? null,
    title: String(title?.(record, context) ?? ""),
  }));
  keyed.sort((a, b) => {
    // Empties go last in both directions.
    if (a.key === null || b.key === null) {
      if (a.key !== b.key) return a.key === null ? 1 : -1;
    } else {
      const order = compareKeys(a.key, b.key);
      if (order !== 0) return sign * order;
    }
    return collator.compare(a.title, b.title) || (a.record.id < b.record.id ? -1 : a.record.id > b.record.id ? 1 : 0);
  });
  return keyed.map(({ record }) => record);
}

function filtered(records: readonly EntityRecord[], filters: readonly ListFilter[], fields: readonly ListField[], context: ListContext) {
  if (filters.length === 0) return records;
  // Resolving dropped every filter on a field the list does not have, so each has its reader.
  const readers = filters.map((filter) => fields.find((field) => field.key === filter.field)?.filterValue);
  return records.filter((record) => filters.every((filter, index) => matchesFilter(filter, readers[index]?.(record, context))));
}

function cleanFilter(filter: ListFilter, field: ListField | undefined, context: ListContext): ListFilter | null {
  if (field?.filter !== filter.type) return null;
  if (filter.type !== "options" || !field.options) return filter;
  const offered = new Set(field.options(context).map((option) => option.id));
  const ids = filter.ids.filter((id) => offered.has(id));
  if (ids.length === filter.ids.length) return filter;
  return ids.length > 0 ? { ...filter, ids } : null;
}

// Drops what names a field or option the list no longer has, or a field that cannot do the job any more. Never
// written back, so undoing a field delete brings its filter back. Returns `state` itself when nothing is dropped, so
// a caller can memoize on it.
export function resolveListState(state: ListState, fields: readonly ListField[], context: ListContext): ListState {
  const fieldOf = (key: string) => fields.find((field) => field.key === key);
  const title = titleOf(fields);
  const cleaned = state.filters.flatMap((filter) => cleanFilter(filter, fieldOf(filter.field), context) ?? []);
  const filters = cleaned.length === state.filters.length && cleaned.every((filter, index) => filter === state.filters[index]) ? state.filters : cleaned;
  const sort = fieldOf(state.sort.field)?.sortKey || !title ? state.sort : { field: title.key, direction: "asc" as const };
  const group = state.group !== null && fieldOf(state.group)?.grouping ? state.group : null;
  const columns = state.columns?.filter((key) => fieldOf(key)?.column) ?? null;
  if (filters === state.filters && sort === state.sort && group === state.group && isSameSetting(columns, state.columns)) return state;
  return { ...state, filters, sort, group, columns };
}

export function applyListState(
  records: readonly EntityRecord[],
  state: ListState,
  fields: readonly ListField[],
  context: ListContext,
): ListResult {
  // Resolved here as well, so a state read before the fields were known never sorts by a fallback of its own.
  const { search, filters, sort, group } = resolveListState(state, fields, context);
  const shown = sorted(filtered(searched(records, search, fields, context), filters, fields, context), sort, fields, context);
  const grouping = group === null ? null : (fields.find((field) => field.key === group)?.grouping ?? null);
  const groups = groupRecords(shown, grouping, context);
  return { total: records.length, records: grouping ? [...new Set(groups.flatMap((one) => one.rows))] : shown, groups };
}
