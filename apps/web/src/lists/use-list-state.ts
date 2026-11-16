import { defaultListState, type EntityType, isSameSetting, type ListState, listStateKeys, listStateReaders, resolveListState } from "@jobtracker/shared";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";
import type { ListData } from "./use-list-data";

// A function builds on the state as the last change left it, so two changes sent before the URL catches up both land.
export type ListChange = Partial<ListState> | ((state: ListState) => Partial<ListState>);

export interface ListStateHandle {
  state: ListState;
  change: (change: ListChange) => void;
}

type Search = Record<string, unknown>;

const params: { [K in keyof ListState]: string } = {
  search: "q",
  filters: "filters",
  sort: "sort",
  group: "group",
  viewType: "type",
  columns: "cols",
};

// The router reads a param that parses as JSON as JSON, so a typed `?q=42` arrives as a number.
const searchParam = (value: unknown) => (typeof value === "number" || typeof value === "boolean" ? String(value) : value);

function readParam<K extends keyof ListState>(key: K, value: unknown) {
  return listStateReaders[key](key === "search" ? searchParam(value) : value);
}

function overridden(base: ListState, search: Search): ListState {
  const state: Record<string, unknown> = { ...base };
  for (const key of listStateKeys) {
    if (!Object.hasOwn(search, params[key])) continue;
    const read = readParam(key, search[params[key]]);
    if (read.ok) state[key] = read.value;
  }
  return state as unknown as ListState;
}

// The URL is the only store: one param per setting that differs from the default, so Back and a reload keep the list.
export function useListState(type: EntityType, data: ListData | undefined): ListStateHandle {
  const search: Search = useSearch({ strict: false });
  const navigate = useNavigate();
  const base = useMemo(() => defaultListState(type), [type]);
  const stateOf = useCallback(
    (search: Search) => {
      const read = overridden(base, search);
      return data ? resolveListState(read, data.fields, data.context) : read;
    },
    [base, data],
  );
  const state = useMemo(() => stateOf(search), [stateOf, search]);

  const change = useCallback(
    (change: ListChange) =>
      navigate({
        to: ".",
        search: (previous: Search) => {
          const patch = typeof change === "function" ? change(stateOf(previous)) : change;
          const next = { ...previous };
          for (const key of listStateKeys) {
            const param = params[key];
            if (Object.hasOwn(patch, key)) {
              if (isSameSetting(patch[key], base[key])) delete next[param];
              else next[param] = patch[key];
            } else if (Object.hasOwn(next, param) && !readParam(key, next[param]).ok) delete next[param];
          }
          return next;
        },
        replace: true,
        // The router scrolls a new page to its top; a list setting is no new page.
        resetScroll: false,
      }),
    [navigate, base, stateOf],
  );

  return { state, change };
}
