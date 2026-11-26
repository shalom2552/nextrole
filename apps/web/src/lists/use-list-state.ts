import {
  asSaved,
  type BuiltInView,
  builtInViews,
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
import { type Identify, useChosenRecords } from "./use-chosen-records";
import type { ListData } from "./use-list-data";

export type ListChange = Partial<ListState> | ((state: ListState) => Partial<ListState>);

export interface ListStateHandle {
  data: ListData | undefined;
  state: ListState;
  change: (change: ListChange) => void;
  current: string | null;
  fixed: boolean;
  viewQuery: LoadingQuery<SavedView | null>;
  dirty: boolean;
  saving: ListState;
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
  hiddenColumns: "hide",
  hideEmpty: "empty",
  cardFields: "card",
};

const searchParam = (value: unknown) => (typeof value === "number" || typeof value === "boolean" ? String(value) : value);

function readParam<K extends keyof ListState>(key: K, value: unknown) {
  return readListSetting(key, key === "search" ? searchParam(value) : value);
}

const builtInSaved: readonly (keyof ListState)[] = ["filters", "sort", "hiddenColumns", "hideEmpty", "cardFields"];

const builtInEditable: readonly (keyof ListState)[] = ["search", ...builtInSaved];

const editableKeys = (builtIn: BuiltInView | null) => (builtIn ? builtInEditable : listStateKeys);

function overridden(base: ListState, search: Search, builtIn: BuiltInView | null): ListState {
  const state: Record<string, unknown> = { ...base };
  for (const key of editableKeys(builtIn)) {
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

function builtInWith(builtIn: BuiltInView, stored: ListState): ListState {
  const next: Record<string, unknown> = { ...builtIn.state };
  for (const key of builtInSaved) next[key] = stored[key];
  return next as unknown as ListState;
}

function readBuiltIn(search: Search, views: readonly SavedView[] | undefined, builtIn: BuiltInView): Read {
  if (!views) return { view: null, base: null, live: overridden(builtIn.state, search, builtIn), gone: false };
  const view = views.find(({ key }) => key === builtIn.key) ?? null;
  const base = view ? builtInWith(builtIn, view.state) : builtIn.state;
  return { view, base, live: overridden(base, search, builtIn), gone: false };
}

function readSearch(search: Search, views: readonly SavedView[] | undefined, all: ListState, builtIn: BuiltInView | null): Read {
  if (builtIn) return readBuiltIn(search, views, builtIn);
  if (!Object.hasOwn(search, viewParam)) return { view: null, base: all, live: overridden(all, search, null), gone: false };
  if (!views) return { view: null, base: null, live: overridden(all, search, null), gone: false };
  const view = views.find(({ id, key }) => id === search[viewParam] && key === null);
  if (!view) return { view: null, base: all, live: all, gone: true };
  return { view, base: view.state, live: overridden(view.state, search, null), gone: false };
}

function findBuiltIn(type: EntityType, viewKey: string | undefined): BuiltInView | null {
  if (viewKey === undefined) return null;
  const view = builtInViews.find((view) => view.entityType === type.slug && view.key === viewKey);
  if (!view) throw new Error(`No built-in view ${viewKey} for ${type.slug}.`);
  return view;
}

export interface ListStateOptions {
  viewKey?: string;
  identify?: Identify;
}

export function useListState(
  type: EntityType,
  loaded: ListData | undefined,
  savedViews: LoadingQuery<readonly SavedView[]>,
  { viewKey, identify }: ListStateOptions = {},
): ListStateHandle {
  const search: Search = useSearch({ strict: false });
  const navigate = useNavigate();
  const all = useMemo(() => defaultListState(type), [type]);
  const builtIn = useMemo(() => findBuiltIn(type, viewKey), [type, viewKey]);
  const views = savedViews.data;

  const read = useMemo(() => readSearch(search, views, all, builtIn), [search, views, all, builtIn]);
  const data = useChosenRecords(loaded, [...read.live.filters, ...(read.base?.filters ?? [])], identify);
  const resolve = useCallback((state: ListState) => (data ? resolveListState(state, data.fields, data.context) : state), [data]);
  const state = useMemo(() => resolve(read.live), [resolve, read]);
  const saving = useMemo(() => (builtIn ? { ...read.live, search: builtIn.state.search } : read.live), [builtIn, read]);
  const dirty = useMemo(
    () => !!data && read.base !== null && !isSameSetting(asSaved(resolve(saving)), asSaved(resolve(read.base))),
    [data, read, saving, resolve],
  );

  const named = builtIn !== null || Object.hasOwn(search, viewParam);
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
        const { base, live, gone } = readSearch(previous, views, all, builtIn);
        const patch = typeof change === "function" ? change(resolve(live)) : change;
        const next = gone ? withoutSettings(previous) : { ...previous };
        if (gone || builtIn) delete next[viewParam];
        const cleaned = base && resolve(base);
        const editable = editableKeys(builtIn);
        for (const key of listStateKeys) {
          const param = params[key];
          if (!editable.includes(key)) delete next[param];
          else if (Object.hasOwn(patch, key)) {
            if (base && cleaned && (isSameSetting(patch[key], base[key]) || isSameSetting(patch[key], cleaned[key]))) delete next[param];
            else next[param] = patch[key];
          } else if (Object.hasOwn(next, param) && !readParam(key, next[param]).ok) delete next[param];
        }
        return next;
      }),
    [replace, views, all, resolve, builtIn],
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

  const reset = useCallback(
    () =>
      replace((previous) => {
        const next = withoutSettings(previous);
        if (builtIn && Object.hasOwn(previous, params.search)) next[params.search] = previous[params.search];
        return next;
      }),
    [replace, builtIn],
  );

  const settleAfter = useCallback(() => {
    const start = search;
    const startViews = views;
    return (saved: SavedView) =>
      replace((previous) => {
        if (!isSameSetting(previous[viewParam], start[viewParam])) return previous;
        const { live } = readSearch(previous, startViews, all, builtIn);
        const next: Search = builtIn ? withoutSettings(previous) : { ...withoutSettings(previous), [viewParam]: saved.id };
        for (const key of editableKeys(builtIn)) if (!isSameSetting(live[key], saved.state[key])) next[params[key]] = live[key];
        return next;
      });
  }, [search, views, replace, all, builtIn]);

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

  const current = builtIn ? (read.view?.id ?? null) : typeof search[viewParam] === "string" ? (search[viewParam] as string) : null;
  return { data, state, change, current, fixed: builtIn !== null, viewQuery, dirty, saving, show, reset, settleAfter, forget };
}
