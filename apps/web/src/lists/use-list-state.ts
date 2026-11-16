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
} from "@jobtracker/shared";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useCallback, useMemo } from "react";
import type { LoadingQuery } from "../api/query-client";
import type { ListData } from "./use-list-data";

// A function builds on the state as the last change left it, so two changes sent before the URL catches up both land.
export type ListChange = Partial<ListState> | ((state: ListState) => Partial<ListState>);

export interface ListStateHandle {
  state: ListState;
  change: (change: ListChange) => void;
  // Read from the URL, so it is known before the views load: All is not shown for a view still loading.
  current: string | null;
  // Pending only while the URL names a view and the views are loading, so the list never shows All first and then
  // jumps to the view.
  viewQuery: LoadingQuery<SavedView | null>;
  // False until the fields and views are in, so a stale part never shows as a change.
  dirty: boolean;
  // Not yet cleaned of gone fields: a save keeps them, so undoing a field's delete brings its filter back to the view.
  live: ListState;
  show: (id: string | null) => void;
  reset: () => void;
  // Called as a save goes out, so a setting changed while it is out stays a change once the saved view is in. A switch
  // made meanwhile is left alone.
  settleAfter: () => (saved: SavedView) => Promise<void>;
  // A deleted current view's unsaved changes go with it, and the URL stops naming it, so an Undo brings it back as a
  // tab without switching to it.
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

// The router reads a param that parses as JSON as JSON, so a typed `?q=42` arrives as a number.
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
  // A view the URL names but that is not there: its params were settings on top of it, so they are ignored and the
  // list reads as All.
  gone: boolean;
}

function readSearch(search: Search, views: readonly SavedView[] | undefined, all: ListState): Read {
  if (!Object.hasOwn(search, viewParam)) return { view: null, base: all, live: overridden(all, search), gone: false };
  if (!views) return { view: null, base: null, live: overridden(all, search), gone: false };
  const view = views.find(({ id }) => id === search[viewParam]);
  if (!view) return { view: null, base: all, live: all, gone: true };
  return { view, base: view.state, live: overridden(view.state, search), gone: false };
}

// The URL is the only store: the current view's id, then one param per setting that differs from that view (or from
// the default on All), so Back and a reload keep the list. The views come from the caller, which also saves them.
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

  const go = useCallback(
    (next: (previous: Search) => Search, replace: boolean) =>
      navigate({
        to: ".",
        search: next,
        replace,
        // The router scrolls a new page to its top; a list setting is no new page.
        resetScroll: false,
      }),
    [navigate],
  );
  const replace = useCallback((next: (previous: Search) => Search) => go(next, true), [go]);

  const change = useCallback(
    (change: ListChange) =>
      replace((previous) => {
        const { base, live, gone } = readSearch(previous, views, all);
        const patch = typeof change === "function" ? change(resolve(live)) : change;
        const next = gone ? withoutSettings(previous) : { ...previous };
        if (gone) delete next[viewParam];
        // A value equal to the base's, as stored or as cleaned of gone fields, leaves its param out. While the views
        // load the base is not known, so every value is written.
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
      // A history entry of its own, unlike every other setting: the switch drops the view's unsaved changes from the
      // URL, and Back brings the view just left back with them.
      go((previous) => {
        const next = withoutSettings(previous);
        if (id === null) delete next[viewParam];
        else next[viewParam] = id;
        return next;
      }, false),
    [go],
  );

  const reset = useCallback(() => replace(withoutSettings), [replace]);

  // Read against the views as they were when the save started.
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
