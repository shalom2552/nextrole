import {
  allViewKey,
  asSaved,
  type BuiltInView,
  builtInViews,
  builtInWith,
  defaultListState,
  type EntityType,
  inViewOrder,
  isSameSetting,
  type ListState,
  listStateKeys,
  readListSetting,
  resolveListState,
  type SavedView,
  viewState,
} from "@nextrole/shared";
import { type RouterHistory, useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type LoadingQuery, settledQuery } from "../api/query-client";
import { type Identify, useChosenRecords } from "./use-chosen-records";
import { useToday } from "../hooks/use-today";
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
  storable: boolean;
  loose: boolean;
  viewQuery: LoadingQuery<SavedView | null>;
  dirty: boolean;
  saving: ListState;
  show: (id: string | null) => unknown;
  pin: () => void;
  reset: () => void;
  settleAfter: () => (saved: SavedView) => Promise<void>;
  forget: (id: string) => Promise<void>;
}

type Search = Record<string, unknown>;

const viewParam = "view";

export const drilledInto = (search: Search, day: string): Search => ({ ...search, day, drilled: true });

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
  calendarField: "date",
  calendarMode: "mode",
  showArchived: "archived",
};

function readParam<K extends keyof ListState>(key: K, value: unknown) {
  return readListSetting(key, key === "search" ? searchParam(value) : value);
}

const editableKeys = (builtIn: BuiltInView | null): readonly (keyof ListState)[] => (builtIn ? ["search", ...builtIn.saved] : listStateKeys);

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
  delete next.day;
  delete next.drilled;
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

interface Place {
  all: ListState;
  home: BuiltInView | null;
  builtIn: BuiltInView | null;
}

function firstSaved(views: readonly SavedView[] | undefined): SavedView | null {
  const tabs = views?.filter(inViewOrder) ?? [];
  const first = tabs[0];
  return first?.key === null && tabs.some(({ key }) => key === allViewKey) ? first : null;
}

function showAll(search: Search, views: readonly SavedView[] | undefined): Search {
  const next = { ...search };
  if (firstSaved(views)) next[viewParam] = allViewKey;
  else delete next[viewParam];
  return next;
}

function readAll(views: readonly SavedView[], { all, home }: Place): { view: SavedView | null; base: ListState } {
  if (!home) return { view: null, base: all };
  const view = views.find(({ key }) => key === home.key) ?? null;
  return { view, base: view ? builtInWith(home, view.state) : all };
}

function readSearch(search: Search, views: readonly SavedView[] | undefined, place: Place): Read {
  const { all, home, builtIn } = place;
  if (builtIn) return readBuiltIn(search, views, builtIn);
  if (!views && (home || Object.hasOwn(search, viewParam))) return { view: null, base: null, live: overridden(all, search, null), gone: false };
  const first = firstSaved(views);
  if (first && !Object.hasOwn(search, viewParam)) return { view: first, base: first.state, live: overridden(first.state, search, null), gone: false };
  if (!Object.hasOwn(search, viewParam) || search[viewParam] === allViewKey) {
    const { view, base } = views ? readAll(views, place) : { view: null, base: all };
    return { view, base, live: overridden(base, search, null), gone: false };
  }
  const view = views?.find(({ id, key }) => id === search[viewParam] && key === null);
  if (!view) {
    const { base } = readAll(views ?? [], place);
    return { view: null, base, live: base, gone: true };
  }
  return { view, base: view.state, live: overridden(view.state, search, null), gone: false };
}

function findBuiltIn(type: EntityType, viewKey: string | undefined): BuiltInView | null {
  if (viewKey === undefined) return null;
  const view = builtInViews.find((view) => view.entityType === type.slug && view.key === viewKey);
  if (!view) throw new Error(`No built-in view ${viewKey} for ${type.slug}.`);
  return view;
}

export function savedStateOf({ place }: ListUrl, views: readonly SavedView[] | undefined, id: string | null): ListState {
  const read = readSearch({ [viewParam]: id ?? allViewKey }, views, place);
  return read.base ?? read.live;
}

export interface ListUrl {
  search: Search;
  place: Place;
  read: Read;
}

export function useListUrl(type: EntityType, views: readonly SavedView[] | undefined, viewKey?: string): ListUrl {
  const search: Search = useSearch({ strict: false });
  const place = useMemo(
    (): Place => ({
      all: defaultListState(type),
      home: builtInViews.find((view) => view.entityType === type.slug && view.key === allViewKey) ?? null,
      builtIn: findBuiltIn(type, viewKey),
    }),
    [type, viewKey],
  );
  const read = useMemo(() => readSearch(search, views, place), [search, views, place]);
  return useMemo(() => ({ search, place, read }), [search, place, read]);
}

export function useListState({ search, place, read: inUrl }: ListUrl, loaded: ListData | undefined, savedViews: LoadingQuery<readonly SavedView[]>, identify?: Identify): ListStateHandle {
  const navigate = useNavigate();
  const views = savedViews.data;
  const { builtIn, home } = place;

  const [typed, setTyped] = useState<Typed | null>(null);
  const [made, setMade] = useState<ListState | null>(null);
  const unsent = useRef<string | null>(null);
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  const latestSearch = useRef(search);
  useLayoutEffect(() => {
    latestSearch.current = search;
    if (typed?.sentFrom !== undefined && typed.sentFrom !== search) setTyped(null);
  }, [search, typed]);
  const data = useChosenRecords(loaded, [...inUrl.live.filters, ...(inUrl.base?.filters ?? [])], identify);
  const today = useToday();
  const resolve = useCallback((state: ListState) => (data ? resolveListState(state, data.fields, data.context, today) : state), [data, today]);

  const patched = useCallback(
    (previous: Search, change: ListChange): Search => {
      const { base, live, gone } = readSearch(previous, views, place);
      const patch = typeof change === "function" ? change(resolve(live)) : change;
      const next = gone ? withoutSettings(previous) : { ...previous };
      if (gone || builtIn) delete next[viewParam];
      if (Object.hasOwn(patch, "calendarMode") || Object.hasOwn(patch, "viewType")) delete next.drilled;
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
    [views, place, resolve, builtIn],
  );

  const shown = useMemo(() => (typed !== null && (typed.sentFrom === undefined || typed.sentFrom === search) ? patched(search, { search: typed.text }) : search), [typed, search, patched]);
  const read = useMemo(() => (shown === search ? inUrl : readSearch(shown, views, place)), [shown, search, inUrl, views, place]);
  const drilled = shown.drilled === true;
  const state = useMemo(() => resolve(drilled ? { ...read.live, calendarMode: "day" } : read.live), [resolve, read, drilled]);
  const saving = useMemo(() => asSaved(read.live), [read]);
  const dirty = useMemo(() => !!data && read.base !== null && !isSameSetting(asSaved(resolve(saving)), asSaved(resolve(read.base))), [data, read, saving, resolve]);

  const stored = useMemo((): readonly (keyof ListState)[] => {
    if (!read.view) return [];
    if (builtIn) return builtIn.saved;
    return read.view.key === null ? listStateKeys : (home?.saved ?? []);
  }, [read, builtIn, home]);
  const { storable, loose } = useMemo(() => {
    if (!dirty || read.base === null) return { storable: false, loose: false };
    const now = asSaved(resolve(saving));
    const was = asSaved(resolve(read.base));
    const differs = listStateKeys.filter((key) => !isSameSetting(now[key], was[key]));
    const userMade = made !== null && isSameSetting(made, saving);
    return { storable: userMade && differs.some((key) => stored.includes(key)), loose: differs.some((key) => !userMade || !stored.includes(key)) };
  }, [dirty, read, saving, resolve, stored, made]);

  const named = builtIn !== null || home !== null || Object.hasOwn(search, viewParam);
  const { error, failureReason, isFetching, refetch } = savedViews;
  const viewQuery = useMemo(
    (): LoadingQuery<SavedView | null> => (named ? { data: read.base === null ? undefined : read.view, error, failureReason, isFetching, refetch } : settledQuery(null, refetch)),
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
      const wrote = written && readSearch(written, views, place).live;
      setMade(wrote ? asSaved(wrote) : null);
      setTyped((current) => (current && wrote?.search === current.text ? { text: current.text, sentFrom } : null));
      return done;
    },
    [navigate, patched, views, place],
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
    (id: string | null) => replace((previous) => (id === null ? showAll(withoutSettings(previous), views) : { ...withoutSettings(previous), [viewParam]: id }), true),
    [replace, views],
  );

  const pinned = inUrl.view?.key === null ? inUrl.view.id : null;
  const pin = useCallback(() => {
    if (builtIn || Object.hasOwn(latestSearch.current, viewParam)) return;
    void navigate({ to: ".", search: (previous: Search) => ({ ...previous, [viewParam]: pinned ?? allViewKey }), replace: true, state: true });
  }, [builtIn, navigate, pinned]);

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
        const { live } = readSearch(previous, startViews, place);
        const next: Search = saved.key !== null ? withoutSettings(previous) : { ...withoutSettings(previous), [viewParam]: saved.id };
        const stored = viewState(saved);
        for (const key of editableKeys(place.builtIn)) if (!isSameSetting(live[key], stored[key])) next[params[key]] = live[key];
        return next;
      });
  }, [search, views, replace, place]);

  const forget = useCallback(
    (id: string) =>
      replace((previous) => {
        const on = Object.hasOwn(previous, viewParam) ? previous[viewParam] : firstSaved(views)?.id;
        if (on !== id) return previous;
        return showAll(
          withoutSettings(previous),
          views?.filter((view) => view.id !== id),
        );
      }, latestSearch.current[viewParam] === id),
    [replace, views],
  );

  const asked = typeof search[viewParam] === "string" && search[viewParam] !== allViewKey ? (search[viewParam] as string) : null;
  const current = builtIn || inUrl.view ? (inUrl.view?.key === allViewKey ? null : (inUrl.view?.id ?? null)) : asked;
  return { data, state, change, typeSearch, settleSearch, current, fixed: builtIn !== null, storable, loose, viewQuery, dirty, saving, show, pin, reset, settleAfter, forget };
}
