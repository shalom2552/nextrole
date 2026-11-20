import type { EntityType } from "../entity-types.js";
import { fail, isRecord, ok, type ParseResult, storableText, tooLong } from "../parse.js";
import { type ListFilter, readFilter } from "./filters.js";
import { isKey, isOneOf } from "./read.js";
import { lists } from "../copy/lists.js";

export const sortDirections = ["asc", "desc"] as const;

export type SortDirection = (typeof sortDirections)[number];

export interface ListSort {
  field: string;
  direction: SortDirection;
}

export const viewTypeIds = ["table"] as const;

export type ViewTypeId = (typeof viewTypeIds)[number];

export interface ListState {
  search: string;
  filters: readonly ListFilter[];
  sort: ListSort;
  group: string | null;
  viewType: ViewTypeId;
  columns: readonly string[] | null;
}

export function defaultListState(type: EntityType): ListState {
  return {
    search: "",
    filters: [],
    sort: type.list?.sort ?? { field: type.titleField, direction: "asc" },
    group: null,
    viewType: "table",
    columns: null,
  };
}

// Well past what any list uses, so a stored view stays small. The api cannot count a type's custom fields as it reads a
// state, so filters and columns get a fixed cap, and each names a field once at most.
export const listStateLimits = { search: 500, filters: 200, columns: 200 } as const;

function readColumns(input: unknown): ParseResult<readonly string[] | null> {
  if (input === null) return ok(null);
  if (!Array.isArray(input) || !input.every(isKey)) return fail(lists.state.columnsError);
  if (new Set(input).size !== input.length) return fail(lists.state.columnOnce);
  if (input.length > listStateLimits.columns) return fail(lists.state.tooManyColumns(listStateLimits.columns.toLocaleString("en-US")));
  return ok(input);
}

// A present value only: `parseListState` gives a missing key its default, and the URL leaves a missing param alone.
export const listStateReaders: { [K in keyof ListState]: (input: unknown) => ParseResult<ListState[K]> } = {
  // jsonb refuses NUL and lone surrogate halves, and a view stores its search.
  search: (input) => {
    if (typeof input !== "string") return fail(lists.state.searchError);
    const search = storableText(input);
    return search.length > listStateLimits.search ? fail(tooLong(lists.state.searchLabel, listStateLimits.search)) : ok(search);
  },
  filters: (input) => {
    if (!Array.isArray(input)) return fail(lists.state.filtersError);
    if (input.length > listStateLimits.filters) return fail(lists.state.tooManyFilters(listStateLimits.filters.toLocaleString("en-US")));
    const filters = input.map(readFilter);
    if (!filters.every((filter) => filter !== null)) return fail(lists.state.filterError);
    if (new Set(filters.map((filter) => filter.field)).size !== filters.length) return fail(lists.state.filterOnce);
    return ok(filters);
  },
  sort: (input) => {
    if (!isRecord(input) || !isKey(input.field)) return fail(lists.state.sortError);
    const { direction } = input;
    if (!isOneOf(sortDirections, direction)) return fail(lists.state.sortDirectionError(sortDirections));
    if (Object.keys(input).length !== 2) return fail(lists.state.sortShapeError);
    return ok({ field: input.field, direction });
  },
  group: (input) => (input === null || isKey(input) ? ok(input) : fail(lists.state.groupError)),
  viewType: (input) => (isOneOf(viewTypeIds, input) ? ok(input) : fail(lists.state.viewTypeError)),
  columns: readColumns,
};

export const listStateKeys = Object.keys(listStateReaders) as readonly (keyof ListState)[];

function firstFilterPerField(input: readonly unknown[]): ListFilter[] {
  const seen = new Set<string>();
  return input.flatMap((entry) => {
    const filter = readFilter(entry);
    if (!filter || seen.has(filter.field)) return [];
    seen.add(filter.field);
    return [filter];
  });
}

const tolerantReaders: typeof listStateReaders = {
  ...listStateReaders,
  filters: (input) => listStateReaders.filters(Array.isArray(input) ? firstFilterPerField(input) : input),
  columns: (input) => readColumns(Array.isArray(input) ? [...new Set(input.filter(isKey))] : input),
};

// A list must open whatever its URL or a stored view holds, which an older version may have written: a filter or column
// that cannot be read is dropped alone, and a second filter on one field, or a column named again, is dropped, the
// first kept. One reader for both, so the URL and the stored views cannot drift apart.
export function readListSetting<K extends keyof ListState>(key: K, input: unknown): ParseResult<ListState[K]> {
  return tolerantReaders[key](input);
}

// Settings are plain data (text, null, lists and records of them), so two equal ones match key by key.
export function isSameSetting(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => Object.hasOwn(b, key) && isSameSetting((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]))
  );
}

// A missing key reads as the type's default, so views stored before a key existed still parse.
export function parseListState(input: unknown, type: EntityType): ParseResult<ListState> {
  if (!isRecord(input)) return fail(lists.state.mustBeObject);
  const unknown = Object.keys(input).find((key) => !listStateKeys.includes(key as keyof ListState));
  if (unknown !== undefined) return fail(lists.state.unknownSetting(unknown));
  const state: Record<string, unknown> = { ...defaultListState(type) };
  for (const key of listStateKeys) {
    if (!Object.hasOwn(input, key)) continue;
    const read = listStateReaders[key](input[key]);
    if (!read.ok) return read;
    state[key] = read.value;
  }
  return ok(state as unknown as ListState);
}
