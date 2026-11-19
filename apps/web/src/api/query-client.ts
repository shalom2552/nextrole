import {
  hashKey,
  notifyManager,
  onlineManager,
  QueryClient,
  type QueryCacheNotifyEvent,
  type QueryKey,
  type UseQueryResult,
  useQueryClient,
} from "@tanstack/react-query";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { ApiError, isTransient } from "./client";

const maxRetries = 2;

// Offline, a read retried would only fail again; the query refetches when the connection is back.
export function shouldRetry(failures: number, error: unknown): boolean {
  return failures < maxRetries && isTransient(error) && navigator.onLine;
}

// A read the server answered. A write's answer put in the cache (`setQueryData`) is no read: it carries only what the
// write sent, and it lands on whatever the cache held, a read the write cancelled put back as it was too.
const isServerRead = (event: QueryCacheNotifyEvent) => event.type === "updated" && event.action.type === "success" && !event.action.manual;

// A read the server answered means the reads on screen that failed for want of an answer (the api restarting) would
// work now. Each section has its own Retry, so without this one Retry leaves the page's other failures up.
function reloadUnansweredOnAnswer(client: QueryClient) {
  client.getQueryCache().subscribe((event) => {
    if (!isServerRead(event)) return;
    void client.refetchQueries(
      { type: "active", predicate: ({ state }) => state.status === "error" && state.fetchStatus === "idle" && isTransient(state.error) },
      { cancelRefetch: false },
    );
  });
}

export function createQueryClient(): QueryClient {
  // TanStack assumes online until an `offline` event, and an app opened offline never gets one: the `online` event
  // would then change nothing, and no query would refetch on reconnect.
  onlineManager.setOnline(navigator.onLine);
  const client = new QueryClient({
    defaultOptions: {
      // "online" (the default) pauses every request while the browser says it is offline, so a page opened offline
      // (the app is a PWA) shows its skeleton forever and a save never ends. Run them, and let them fail into the
      // error states every screen already has.
      // Under "always", TanStack's default for `refetchOnReconnect` turns false, so it is set here.
      queries: { networkMode: "always", retry: shouldRetry, refetchOnReconnect: true },
      mutations: { networkMode: "always", retry: false },
    },
  });
  reloadUnansweredOnAnswer(client);
  return client;
}

export type LoadingQuery<T = unknown> = Pick<UseQueryResult<T>, "data" | "error" | "isFetching"> & { refetch: () => Promise<unknown> };

// A 404: what the query reads was deleted (elsewhere, or by an undo), so data cached for it is no longer worth showing.
export const isGone = (error: unknown): boolean => error instanceof ApiError && error.status === 404;

// The failure a screen shows in place of its data, or null. Data once loaded stays on screen when a refetch fails
// (`useRefreshFailed` says so, once, for every screen), unless the refetch found it gone, and a retry under way shows
// as loading. Gone is decided first: TanStack keeps the error through a refetch while data is cached, so a later
// refetch (on focus or reconnect) keeps the deleted thing off screen, and one that finds it back clears the error.
export function loadFailure(query: Omit<LoadingQuery, "refetch">): Error | null {
  if (isGone(query.error)) return query.error;
  if (query.isFetching) return null;
  return query.data === undefined ? query.error : null;
}

// Two loads a screen needs both of, as one: its data once both are in, either's failure, and Retry for both.
export function bothLoaded<A, B>(main: LoadingQuery<A>, also: LoadingQuery<B>): LoadingQuery<A> {
  return { ...allLoaded<unknown>([main, also]), data: also.data === undefined ? undefined : main.data };
}

// Several loads of one kind as one: every one's data once all are in.
export function allLoaded<T>(queries: readonly LoadingQuery<T>[]): LoadingQuery<T[]> {
  return {
    data: queries.every((query) => query.data !== undefined) ? queries.map((query) => query.data as T) : undefined,
    error: queries.find((query) => query.error)?.error ?? null,
    isFetching: queries.some((query) => query.isFetching),
    refetch: () => Promise.all(queries.map((query) => query.refetch())),
  };
}

// True while a query on screen shows data that its last refetch failed to bring up to date.
export function useRefreshFailed(): boolean {
  const cache = useQueryClient().getQueryCache();
  return useSyncExternalStore(
    (notify) => cache.subscribe(notify),
    () => cache.findAll({ type: "active" }).some(({ state }) => state.status === "error" && state.data !== undefined && !isGone(state.error)),
  );
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    (notify) => onlineManager.subscribe(notify),
    () => onlineManager.isOnline(),
  );
}

// True once the server answered the query under `queryKey` since the caller mounted (or since `queryKey` changed).
export function useReadSinceMount(queryKey: QueryKey): boolean {
  const cache = useQueryClient().getQueryCache();
  const hash = hashKey(queryKey);
  const [readFor, setReadFor] = useState<string | null>(null);
  const read = readFor === hash;
  // A layout effect, so it listens before the query's own effects send its first read. The answer is told through
  // TanStack's notify queue, so it renders with the data it brought, not before.
  useLayoutEffect(() => {
    if (read) return;
    return cache.subscribe((event) => {
      if (event.query.queryHash === hash && isServerRead(event)) notifyManager.schedule(() => setReadFor(hash));
    });
  }, [cache, hash, read]);
  return read;
}

interface Counter {
  count: number;
  subscribe: (notify: () => void) => () => void;
}

const reconnectReads = new WeakMap<QueryClient, Counter>();

// Counts the times the browser came back online and the server then answered every query on screen again, so what each
// one shows is what the server holds. Listens only while something reads it.
function reconnectReadsOf(queryClient: QueryClient): Counter {
  const known = reconnectReads.get(queryClient);
  if (known) return known;
  const cache = queryClient.getQueryCache();
  const listeners = new Set<() => void>();
  let waiting: Set<string> | null = null;
  let stop = () => {};
  function settle() {
    if (!waiting) return;
    // A query gone from screen meanwhile is not waited for.
    for (const hash of waiting) if (!cache.get(hash)?.isActive()) waiting.delete(hash);
    if (waiting.size > 0) return;
    waiting = null;
    notifyManager.schedule(() => {
      counter.count += 1;
      for (const notify of listeners) notify();
    });
  }
  function start() {
    const offOnline = onlineManager.subscribe((online) => {
      waiting = online ? new Set(cache.findAll({ type: "active" }).map((query) => query.queryHash)) : null;
      settle();
    });
    const offCache = cache.subscribe((event) => {
      if (waiting && isServerRead(event)) waiting.delete(event.query.queryHash);
      settle();
    });
    stop = () => {
      offOnline();
      offCache();
      waiting = null;
    };
  }
  const counter: Counter = {
    count: 0,
    subscribe(notify) {
      if (listeners.size === 0) start();
      listeners.add(notify);
      return () => {
        listeners.delete(notify);
        if (listeners.size === 0) stop();
      };
    },
  };
  reconnectReads.set(queryClient, counter);
  return counter;
}

export function useReadAfterReconnect(): number {
  const counter = reconnectReadsOf(useQueryClient());
  return useSyncExternalStore(counter.subscribe, () => counter.count);
}
