import { onlineManager, QueryClient, type UseQueryResult, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import { ApiError, isTransient } from "./client";

const maxRetries = 2;

// Offline, a read retried would only fail again; the query refetches when the connection is back.
export function shouldRetry(failures: number, error: unknown): boolean {
  return failures < maxRetries && isTransient(error) && navigator.onLine;
}

export function createQueryClient(): QueryClient {
  // TanStack assumes online until an `offline` event, and an app opened offline never gets one: the `online` event
  // would then change nothing, and no query would refetch on reconnect.
  onlineManager.setOnline(navigator.onLine);
  return new QueryClient({
    defaultOptions: {
      // "online" (the default) pauses every request while the browser says it is offline, so a page opened offline
      // (the app is a PWA) shows its skeleton forever and a save never ends. Run them, and let them fail into the
      // error states every screen already has.
      // Under "always", TanStack's default for `refetchOnReconnect` turns false, so it is set here.
      queries: { networkMode: "always", retry: shouldRetry, refetchOnReconnect: true },
      mutations: { networkMode: "always", retry: false },
    },
  });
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
