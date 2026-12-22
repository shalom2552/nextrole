import type { EntityType } from "../entity-types.js";
import { fail, isRecord, ok, type ParseResult, storableText, tooLong } from "../parse.js";
import { type ListFilter, readFilter } from "./filters.js";
import { isKey, isOneOf } from "./read.js";
import { lists } from "../copy/lists.js";

const sortDirections = ["asc", "desc"] as const;

export type SortDirection = (typeof sortDirections)[number];

export interface ListSort {
  field: string;
  direction: SortDirection;
}

export const viewTypeIds = ["table", "kanban", "calendar"] as const;

export type ViewTypeId = (typeof viewTypeIds)[number];

export const calendarModes = ["day", "week", "month"] as const;

export type CalendarMode = (typeof calendarModes)[number];

export interface ListState {
  search: string;
  filters: readonly ListFilter[];
  sort: ListSort;
  group: string | null;
  viewType: ViewTypeId;
  columns: readonly string[] | null;
  hiddenColumns: readonly string[];
  hideEmpty: boolean;
  cardFields: readonly string[] | null;
  calendarField: string | null;
  calendarMode: CalendarMode;
  showArchived: boolean;
}

export function defaultListState(type: EntityType): ListState {
  return {
    search: "",
    filters: [],
    sort: type.list?.sort ?? { field: type.titleField, direction: "asc" },
    group: null,
    viewType: "table",
    columns: null,
    hiddenColumns: [],
    hideEmpty: false,
    cardFields: null,
    calendarField: null,
    calendarMode: "month",
    showArchived: false,
  };
}

export const listStateLimits = { search: 500, filters: 200, columns: 200, hiddenColumns: 1000, cardFields: 200 } as const;

type KeyListSetting = "columns" | "hiddenColumns" | "cardFields";

function readKeys(setting: KeyListSetting, input: unknown): ParseResult<readonly string[]> {
  const words = lists.state.keyLists[setting];
  if (!Array.isArray(input)) return fail(words.notList);
  if (!input.every(isKey)) return fail(words.badEntry);
  if (new Set(input).size !== input.length) return fail(words.once);
  const limit = listStateLimits[setting];
  if (input.length > limit) return fail(words.tooMany(limit.toLocaleString("en-US")));
  return ok(input);
}

const readColumns = (input: unknown): ParseResult<readonly string[] | null> => (input === null ? ok(null) : readKeys("columns", input));

const readCardFields = (input: unknown): ParseResult<readonly string[] | null> => (input === null ? ok(null) : readKeys("cardFields", input));

const readHiddenColumns = (input: unknown) => readKeys("hiddenColumns", input);

const firstKeys = (input: unknown) => (Array.isArray(input) ? [...new Set(input.filter(isKey))] : input);

export const listStateReaders: { [K in keyof ListState]: (input: unknown) => ParseResult<ListState[K]> } = {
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
  hiddenColumns: readHiddenColumns,
  hideEmpty: (input) => (typeof input === "boolean" ? ok(input) : fail(lists.state.hideEmptyError)),
  cardFields: readCardFields,
  calendarField: (input) => (input === null || isKey(input) ? ok(input) : fail(lists.state.calendarFieldError)),
  calendarMode: (input) => (isOneOf(calendarModes, input) ? ok(input) : fail(lists.state.calendarModeError(calendarModes))),
  showArchived: (input) => (typeof input === "boolean" ? ok(input) : fail(lists.state.showArchivedError)),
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
  columns: (input) => readColumns(firstKeys(input)),
  hiddenColumns: (input) => readHiddenColumns(firstKeys(input)),
  cardFields: (input) => readCardFields(firstKeys(input)),
};

export function readListSetting<K extends keyof ListState>(key: K, input: unknown): ParseResult<ListState[K]> {
  return tolerantReaders[key](input);
}

export function isSameSetting(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every((key) => Object.hasOwn(b, key) && isSameSetting((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key]));
}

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
