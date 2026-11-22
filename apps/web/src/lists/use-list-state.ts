import {
  asSaved,
  defaultListState,
  type EntityType,
  isSameSetting,
  type ListState,
  listStateKeys,
  readListSetting,
  resolveListState,
  type SavedView,
} from "@nextrole/shared";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";
import type { LoadingQuery } from "../api/query-client";
import type { ListData } from "./use-list-data";

export type ListChange = Partial<ListState> | ((state: ListState) => Partial<ListState>);

export interface ListStateHandle {
  state: ListState;
  change: (change: ListChange) => void;
  current: string | null;
  viewQuery: LoadingQuery<SavedView | null>;
  dirty: boolean;
  live: ListState;
  show: (id: string | null) => void;
  reset: () => void;
  settleAfter: () => (saved: SavedView) => Promise<void>;
  forget: (id: string) => Promise<void>;
}

type Search = Record<string, unknown>;

const viewParam = "view";

const params: { [K in keyof ListState]: string } = {
  search: "q",
  filters: "filters",
  sort: "sort",
  group: "group",
  viewType: "type",
  columns: "cols",
};

const searchParam = (value: unknown) => (typeof value === "number" || typeof value === "boolean" ? String(value) : value);

function readParam<K extends keyof ListState>(key: K, value: unknown) {
  return readListSetting(key, key === "search" ? searchParam(value) : value);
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

function withoutSettings(search: Search): Search {
  const next = { ...search };
  for (const key of listStateKeys) delete next[params[key]];
  return next;
}

interface Read {
  view: SavedView | null;
  base: ListState | null;
  live: ListState;
  gone: boolean;
}

function readSearch(search: Search, views: readonly SavedView[] | undefined, all: ListState): Read {
  if (!Object.hasOwn(search, viewParam)) return { view: null, base: all, live: overridden(all, search), gone: false };
  if (!views) return { view: null, base: null, live: overridden(all, search), gone: false };
  const view = views.find(({ id }) => id === search[viewParam]);
  if (!view) return { view: null, base: all, live: all, gone: true };
  return { view, base: view.state, live: overridden(view.state, search), gone: false };
}

export function useListState(type: EntityType, data: ListData | undefined, savedViews: LoadingQuery<readonly SavedView[]>): ListStateHandle {
  const search: Search = useSearch({ strict: false });
  const navigate = useNavigate();
  const all = useMemo(() => defaultListState(type), [type]);
  const views = savedViews.data;

  const resolve = useCallback((state: ListState) => (data ? resolveListState(state, data.fields, data.context) : state), [data]);
  const read = useMemo(() => readSearch(search, views, all), [search, views, all]);
  const state = useMemo(() => resolve(read.live), [resolve, read]);
  const dirty = useMemo(
    () => !!data && read.base !== null && !isSameSetting(asSaved(state), asSaved(resolve(read.base))),
    [data, read, state, resolve],
  );

  const named = Object.hasOwn(search, viewParam);
  const { error, isFetching, refetch } = savedViews;
  const viewQuery = useMemo(
    (): LoadingQuery<SavedView | null> =>
      named ? { data: read.base === null ? undefined : read.view, error, isFetching, refetch } : { data: null, error: null, isFetching: false, refetch },
    [named, read, error, isFetching, refetch],
  );

  const replace = useCallback(
    (next: (previous: Search) => Search) =>
      navigate({
        to: ".",
        search: next,
        replace: true,
        state: true,
        resetScroll: false,
      }),
    [navigate],
  );

  const change = useCallback(
    (change: ListChange) =>
      replace((previous) => {
        const { base, live, gone } = readSearch(previous, views, all);
        const patch = typeof change === "function" ? change(resolve(live)) : change;
        const next = gone ? withoutSettings(previous) : { ...previous };
        if (gone) delete next[viewParam];
        const cleaned = base && resolve(base);
        for (const key of listStateKeys) {
          const param = params[key];
          if (Object.hasOwn(patch, key)) {
            if (base && cleaned && (isSameSetting(patch[key], base[key]) || isSameSetting(patch[key], cleaned[key]))) delete next[param];
            else next[param] = patch[key];
          } else if (Object.hasOwn(next, param) && !readParam(key, next[param]).ok) delete next[param];
        }
        return next;
      }),
    [replace, views, all, resolve],
  );

  const show = useCallback(
    (id: string | null) =>
      replace((previous) => {
        const next = withoutSettings(previous);
        if (id === null) delete next[viewParam];
        else next[viewParam] = id;
        return next;
      }),
    [replace],
  );

  const reset = useCallback(() => replace(withoutSettings), [replace]);

  const settleAfter = useCallback(() => {
    const start = search;
    const startViews = views;
    return (saved: SavedView) =>
      replace((previous) => {
        if (!isSameSetting(previous[viewParam], start[viewParam])) return previous;
        const { live } = readSearch(previous, startViews, all);
        const next: Search = { ...withoutSettings(previous), [viewParam]: saved.id };
        for (const key of listStateKeys) if (!isSameSetting(live[key], saved.state[key])) next[params[key]] = live[key];
        return next;
      });
  }, [search, views, replace, all]);

  const forget = useCallback(
    (id: string) =>
      replace((previous) => {
        if (previous[viewParam] !== id) return previous;
        const next = withoutSettings(previous);
        delete next[viewParam];
        return next;
      }),
    [replace],
  );

  const current = typeof search[viewParam] === "string" ? (search[viewParam] as string) : null;
  return { state, change, current, viewQuery, dirty, live: read.live, show, reset, settleAfter, forget };
}
