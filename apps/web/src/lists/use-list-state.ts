import {
  asSaved,
  type BuiltInView,
  builtInSaved,
  builtInViews,
  builtInWith,
  defaultListState,
  type EntityType,
  isSameSetting,
  type ListState,
  listStateKeys,
  readListSetting,
  resolveListState,
  type SavedView,
} from "@nextrole/shared";
import { type RouterHistory, useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type LoadingQuery, settledQuery } from "../api/query-client";
import { type Identify, useChosenRecords } from "./use-chosen-records";
import type { ListData } from "./use-list-data";
import { searchParam } from "@/lib/search-param";

export type ListChange = Partial<ListState> | ((state: ListState) => Partial<ListState>);

export interface ListStateHandle {
  data: ListData | undefined;
  state: ListState;
  change: (change: ListChange) => void;
  typeSearch: (text: string) => void;
  settleSearch: () => void;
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

const searchPause = 200;

interface Typed {
  text: string;
  sentFrom?: Search;
}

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
  showArchived: "archived",
};

function readParam<K extends keyof ListState>(key: K, value: unknown) {
  return readListSetting(key, key === "search" ? searchParam(value) : value);
}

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

export function useShowArchived(type: EntityType, views: readonly SavedView[] | undefined, viewKey?: string): boolean {
  const search: Search = useSearch({ strict: false });
  const all = useMemo(() => defaultListState(type), [type]);
  const builtIn = useMemo(() => findBuiltIn(type, viewKey), [type, viewKey]);
  return readSearch(search, views, all, builtIn).live.showArchived;
}

interface ListStateOptions {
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

  const [typed, setTyped] = useState<Typed | null>(null);
  const unsent = useRef<string | null>(null);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latestSearch = useRef(search);
  useLayoutEffect(() => {
    latestSearch.current = search;
    if (typed?.sentFrom !== undefined && typed.sentFrom !== search) setTyped(null);
  }, [search, typed]);
  const inUrl = useMemo(() => readSearch(search, views, all, builtIn), [search, views, all, builtIn]);
  const data = useChosenRecords(loaded, [...inUrl.live.filters, ...(inUrl.base?.filters ?? [])], identify);
  const resolve = useCallback((state: ListState) => (data ? resolveListState(state, data.fields, data.context) : state), [data]);

  const patched = useCallback(
    (previous: Search, change: ListChange): Search => {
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
    },
    [views, all, resolve, builtIn],
  );

  const shown = useMemo(
    () => (typed !== null && (typed.sentFrom === undefined || typed.sentFrom === search) ? patched(search, { search: typed.text }) : search),
    [typed, search, patched],
  );
  const read = useMemo(() => (shown === search ? inUrl : readSearch(shown, views, all, builtIn)), [shown, search, inUrl, views, all, builtIn]);
  const state = useMemo(() => resolve(read.live), [resolve, read]);
  const saving = useMemo(() => asSaved(read.live), [read]);
  const dirty = useMemo(
    () => !!data && read.base !== null && !isSameSetting(asSaved(resolve(saving)), asSaved(resolve(read.base))),
    [data, read, saving, resolve],
  );

  const named = builtIn !== null || Object.hasOwn(search, viewParam);
  const { error, failureReason, isFetching, refetch } = savedViews;
  const viewQuery = useMemo(
    (): LoadingQuery<SavedView | null> =>
      named
        ? { data: read.base === null ? undefined : read.view, error, failureReason, isFetching, refetch }
        : settledQuery(null, refetch),
    [named, read, error, failureReason, isFetching, refetch],
  );

  const replace = useCallback(
    (next: (previous: Search) => Search, resetScroll = false) => {
      clearTimeout(pause.current);
      const text = unsent.current;
      unsent.current = null;
      const sentFrom = latestSearch.current;
      let written: Search | undefined;
      const done = navigate({
        to: ".",
        search: (previous: Search) => {
          written = next(text === null ? previous : patched(previous, { search: text }));
          return written;
        },
        replace: true,
        state: true,
        resetScroll,
      });
      const keeps = (current: Typed) => written !== undefined && readSearch(written, views, all, builtIn).live.search === current.text;
      setTyped((current) => (current && keeps(current) ? { text: current.text, sentFrom } : null));
      return done;
    },
    [navigate, patched, views, all, builtIn],
  );

  const router = useRouter();
  const pathname = router.state.location.pathname;
  const writeNow = useRef(() => {});
  writeNow.current = () => {
    clearTimeout(pause.current);
    const text = unsent.current;
    unsent.current = null;
    const { history, options } = router;
    const at = history.location;
    if (text === null || at.pathname !== pathname) return;
    const next = patched(options.parseSearch(at.search), { search: text });
    history.replace(`${at.pathname}${options.stringifySearch(next)}${at.hash}`, at.state, { ignoreBlocker: true });
    history.flush();
    setTyped(null);
  };
  useEffect(() => {
    const leave = () => writeNow.current();
    const history: RouterHistory = router.history;
    const unblock = history.block({
      enableBeforeUnload: false,
      blockerFn: ({ action, currentLocation, nextLocation }) => {
        if (action === "PUSH") leave();
        if (action === "PUSH" || action === "REPLACE" || unsent.current === null) return false;
        const delta = nextLocation.state.__TSR_index - currentLocation.state.__TSR_index;
        const goOn = () => {
          leave();
          history.go(delta, { ignoreBlocker: true });
        };
        window.addEventListener("popstate", goOn, { once: true });
        return true;
      },
    });
    return () => {
      unblock();
      leave();
    };
  }, [router]);

  const change = useCallback((change: ListChange) => replace((previous) => patched(previous, change)), [replace, patched]);

  const settleSearch = useCallback(() => {
    if (unsent.current !== null) void replace((previous) => previous);
  }, [replace]);
  const settleLater = useRef(settleSearch);
  settleLater.current = settleSearch;

  const typeSearch = useCallback((text: string) => {
    unsent.current = text;
    setTyped({ text });
    clearTimeout(pause.current);
    pause.current = setTimeout(() => settleLater.current(), searchPause);
  }, []);

  const show = useCallback(
    (id: string | null) =>
      replace((previous) => {
        const next = withoutSettings(previous);
        if (id === null) delete next[viewParam];
        else next[viewParam] = id;
        return next;
      }, true),
    [replace],
  );

  const reset = useCallback(
    () =>
      replace((previous) => {
        const next = withoutSettings(previous);
        if (Object.hasOwn(previous, params.search)) next[params.search] = previous[params.search];
        return next;
      }),
    [replace],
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
      }, latestSearch.current[viewParam] === id),
    [replace],
  );

  const current = builtIn ? (read.view?.id ?? null) : typeof search[viewParam] === "string" ? (search[viewParam] as string) : null;
  return { data, state, change, typeSearch, settleSearch, current, fixed: builtIn !== null, viewQuery, dirty, saving, show, reset, settleAfter, forget };
}
