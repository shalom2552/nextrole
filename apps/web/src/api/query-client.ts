import { hashKey, notifyManager, onlineManager, QueryClient, type QueryCacheNotifyEvent, type QueryKey, type UseQueryResult, useQueryClient } from "@tanstack/react-query";
import { useLayoutEffect, useState, useSyncExternalStore } from "react";
import { ApiError, isTransient } from "./client";

const maxRetries = 2;

export function shouldRetry(failures: number, error: unknown): boolean {
  return failures < maxRetries && isTransient(error) && navigator.onLine;
}

const isServerRead = (event: QueryCacheNotifyEvent) => event.type === "updated" && event.action.type === "success" && !event.action.manual;

function reloadUnansweredOnAnswer(client: QueryClient) {
  client.getQueryCache().subscribe((event) => {
    if (!isServerRead(event)) return;
    void client.refetchQueries({ type: "active", predicate: ({ state }) => state.status === "error" && state.fetchStatus === "idle" && isTransient(state.error) }, { cancelRefetch: false });
  });
}

export function createQueryClient(): QueryClient {
  onlineManager.setOnline(navigator.onLine);
  notifyManager.setScheduler(queueMicrotask);
  const client = new QueryClient({
    defaultOptions: {
      queries: { networkMode: "always", retry: shouldRetry, refetchOnReconnect: true },
      mutations: { networkMode: "always", retry: false },
    },
  });
  reloadUnansweredOnAnswer(client);
  return client;
}

export type LoadingQuery<T = unknown> = Pick<UseQueryResult<T>, "data" | "error" | "failureReason" | "isFetching"> & { refetch: () => Promise<unknown> };

export const settledQuery = <T>(data: T, refetch: () => Promise<unknown> = () => Promise.resolve()): LoadingQuery<T> => ({
  data,
  error: null,
  failureReason: null,
  isFetching: false,
  refetch,
});

export const sectionRead = { staleTime: 5000, refetchOnReconnect: "always" } as const;

export const isGone = (error: unknown): boolean => error instanceof ApiError && error.status === 404;

export function loadFailure(query: Omit<LoadingQuery, "refetch">): Error | null {
  if (isGone(query.error)) return query.error;
  if (query.data !== undefined) return null;
  if (query.isFetching) return isTransient(query.failureReason) ? query.failureReason : null;
  return query.error;
}

export const unlessGone = <T>(query: LoadingQuery<T>): LoadingQuery<T> => ({ ...query, error: isGone(query.error) ? null : query.error });

export function bothLoaded<A, B>(main: LoadingQuery<A>, also: LoadingQuery<B>): LoadingQuery<readonly [A, B]> {
  return { ...allLoaded<unknown>([main, also]), data: main.data === undefined || also.data === undefined ? undefined : [main.data, also.data] };
}

export function allLoaded<T>(queries: readonly LoadingQuery<T>[]): LoadingQuery<T[]> {
  return {
    data: queries.every((query) => query.data !== undefined) ? queries.map((query) => query.data as T) : undefined,
    error: queries.find((query) => query.error)?.error ?? null,
    failureReason: queries.find((query) => query.data === undefined && query.failureReason)?.failureReason ?? null,
    isFetching: queries.some((query) => query.isFetching),
    refetch: () => Promise.all(queries.map((query) => query.refetch())),
  };
}

export function useRefreshFailed(): boolean {
  const cache = useQueryClient().getQueryCache();
  return useSyncExternalStore(
    (notify) => cache.subscribe(notify),
    () =>
      cache
        .findAll({ type: "active" })
        .some(({ state }) => state.data !== undefined && !isGone(state.error) && (state.status === "error" || (state.fetchFailureCount > 0 && isTransient(state.fetchFailureReason)))),
  );
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    (notify) => onlineManager.subscribe(notify),
    () => onlineManager.isOnline(),
  );
}

export function useReadSinceMount(queryKey: QueryKey): boolean {
  const cache = useQueryClient().getQueryCache();
  const hash = hashKey(queryKey);
  const [readFor, setReadFor] = useState<string | null>(null);
  const read = readFor === hash;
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

function reconnectReadsOf(queryClient: QueryClient): Counter {
  const known = reconnectReads.get(queryClient);
  if (known) return known;
  const cache = queryClient.getQueryCache();
  const listeners = new Set<() => void>();
  let waiting: Set<string> | null = null;
  let stop = () => {};
  function settle() {
    if (!waiting) return;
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
