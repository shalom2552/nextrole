import type { EntityType } from "../entity-types.js";
import { fail, isRecord, ok, type ParseResult, storableText } from "../parse.js";

export const sortDirections = ["asc", "desc"] as const;

export type SortDirection = (typeof sortDirections)[number];

export interface ListSort {
  field: string;
  direction: SortDirection;
}

export type FilterType = "number" | "date" | "options" | "checkbox";

export type ListFilter =
  | { field: string; type: "number"; op: "lt" | "gt" | "eq"; value: number }
  | { field: string; type: "number"; op: "between"; from: number; to: number }
  | { field: string; type: "date"; op: "before" | "after"; date: string }
  | { field: string; type: "date"; op: "between"; from: string; to: string }
  | { field: string; type: "options"; ids: readonly string[] }
  | { field: string; type: "checkbox"; checked: boolean };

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
    sort: { field: type.titleField, direction: "asc" },
    group: null,
    viewType: "table",
    columns: null,
  };
}

const isKey = (value: unknown): value is string => typeof value === "string" && value !== "";

// A present value only: `parseListState` gives a missing key its default, and the URL leaves a missing param alone.
export const listStateReaders: { [K in keyof ListState]: (input: unknown) => ParseResult<ListState[K]> } = {
  // jsonb refuses NUL and lone surrogate halves, and a view stores its search.
  search: (input) => (typeof input === "string" ? ok(storableText(input)) : fail("Search must be text.")),
  // Filters are read once their editors exist; until then only no filters is valid.
  filters: (input) => (Array.isArray(input) && input.length === 0 ? ok([]) : fail("Filters must be a list of filters.")),
  sort: (input) => {
    if (!isRecord(input) || !isKey(input.field)) return fail("Sort must name a field.");
    if (!sortDirections.includes(input.direction as SortDirection)) return fail("Sort direction must be asc or desc.");
    if (Object.keys(input).length !== 2) return fail("Sort holds only a field and a direction.");
    return ok({ field: input.field, direction: input.direction as SortDirection });
  },
  group: (input) => (input === null || isKey(input) ? ok(input) : fail("Group must name a field or be empty.")),
  viewType: (input) =>
    viewTypeIds.includes(input as ViewTypeId) ? ok(input as ViewTypeId) : fail("View type must be one of the known types."),
  columns: (input) =>
    input === null || (Array.isArray(input) && input.every(isKey)) ? ok(input) : fail("Columns must be a list of fields or empty."),
};

export const listStateKeys = Object.keys(listStateReaders) as readonly (keyof ListState)[];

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
  if (!isRecord(input)) return fail("A list state must be an object.");
  const unknown = Object.keys(input).find((key) => !listStateKeys.includes(key as keyof ListState));
  if (unknown !== undefined) return fail(`Unknown list setting: ${unknown}.`);
  const state: Record<string, unknown> = { ...defaultListState(type) };
  for (const key of listStateKeys) {
    if (!Object.hasOwn(input, key)) continue;
    const read = listStateReaders[key](input[key]);
    if (!read.ok) return read;
    state[key] = read.value;
  }
  return ok(state as unknown as ListState);
}
