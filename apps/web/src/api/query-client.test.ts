import { copy } from "@nextrole/shared";
import { onlineManager, QueryClientProvider, QueryObserver } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { ApiError, apiRequest } from "./client";
import { createQueryClient, loadFailure, shouldRetry, useReadSinceMount } from "./query-client";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  onlineManager.setOnline(true);
});

test("a refusal is never retried; a transient failure is, twice", () => {
  expect(shouldRetry(0, new ApiError(copy.common.notFoundError, 404))).toBe(false);
  expect(shouldRetry(0, new ApiError("Bad request.", 400))).toBe(false);
  expect(shouldRetry(0, new ApiError(copy.common.unexpectedError, 500))).toBe(false);
  expect(shouldRetry(0, new TypeError("x is undefined"))).toBe(false);

  const busy = new ApiError(copy.server.busyError, 503);
  expect(shouldRetry(0, busy)).toBe(true);
  expect(shouldRetry(1, busy)).toBe(true);
  expect(shouldRetry(2, busy)).toBe(false);
  expect(shouldRetry(0, new ApiError("Couldn't reach the server.", 0))).toBe(true);
});

test("with nothing loaded, a server that gives no answer shows as a failure from the first try, while the retries still wait", async () => {
  const fetch = vi.fn(async () => new Response("", { status: 502 }));
  vi.stubGlobal("fetch", fetch);
  const client = createQueryClient();
  const observer = new QueryObserver(client, { queryKey: ["down"], queryFn: () => apiRequest<string[]>("/api/down") });
  const first = new Promise<ReturnType<typeof observer.getCurrentResult>>((resolve) =>
    observer.subscribe((result) => result.failureCount > 0 && resolve(result)),
  );
  expect(loadFailure(observer.getCurrentResult())).toBeNull();

  const failed = await first;

  expect(failed.isFetching).toBe(true);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(loadFailure(failed)).toMatchObject({ status: 502 });
  await client.cancelQueries();
  client.clear();
});

test("a failed try hides nothing already on screen, and a record found gone stays a failure", () => {
  const down = new ApiError(copy.common.serverDownError, 502);
  const gone = new ApiError(copy.common.notFoundError, 404);

  expect(loadFailure({ data: ["rows"], error: null, failureReason: down, isFetching: true })).toBeNull();
  expect(loadFailure({ data: ["rows"], error: gone, failureReason: null, isFetching: true })).toBe(gone);
});

test("offline, nothing is retried", () => {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);

  expect(shouldRetry(0, new ApiError("You're offline.", 0))).toBe(false);
});

test("offline, a read runs and fails into its error state instead of waiting as loading", async () => {
  onlineManager.setOnline(false);
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const client = createQueryClient();
  const queryFn = vi.fn(async () => {
    throw new ApiError("You're offline.", 0);
  });

  const observer = new QueryObserver(client, { queryKey: ["offline"], queryFn });
  const settled = new Promise<string>((resolve) => observer.subscribe((result) => result.status !== "pending" && resolve(result.status)));

  expect(await settled).toBe("error");
  expect(queryFn).toHaveBeenCalledTimes(1);
});

test("offline, a write runs and fails instead of waiting", async () => {
  onlineManager.setOnline(false);
  const client = createQueryClient();
  const mutationFn = vi.fn(async () => {
    throw new ApiError("You're offline.", 0);
  });

  await expect(client.getMutationCache().build(client, { mutationFn }).execute(undefined)).rejects.toThrow("You're offline.");
});

test("opened offline, a failed read refetches by itself once the connection is back", async () => {
  const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
  const client = createQueryClient();
  client.mount();
  let up = false;
  const queryFn = vi.fn(async () => {
    if (!up) throw new ApiError("You're offline.", 0);
    return "rows";
  });
  const observer = new QueryObserver(client, { queryKey: ["opened-offline"], queryFn });
  const results: string[] = [];
  const loaded = new Promise<void>((resolve) =>
    observer.subscribe((result) => {
      results.push(result.status);
      if (result.data === "rows") resolve();
    }),
  );
  await vi.waitFor(() => expect(results).toContain("error"));

  up = true;
  online.mockReturnValue(true);
  window.dispatchEvent(new Event("online"));

  await loaded;
  expect(queryFn).toHaveBeenCalledTimes(2);
  client.unmount();
});

test("once the server answers one read, every read on screen that failed for want of an answer loads again; a refusal does not", async () => {
  const client = createQueryClient();
  let up = false;
  const unanswered = (rows: string) =>
    vi.fn(async () => {
      if (!up) throw new ApiError("The server took too long to answer. Try again.", 0);
      return rows;
    });
  const list = unanswered("rows");
  const views = unanswered("views");
  const missing = vi.fn(async () => {
    throw new ApiError(copy.common.notFoundError, 404);
  });
  const watch = (key: string, queryFn: () => Promise<string>) => {
    const observer = new QueryObserver(client, { queryKey: [key], queryFn, retry: false });
    const results: { status: string; data?: string }[] = [];
    observer.subscribe((result) => results.push({ status: result.status, data: result.data }));
    return { observer, results };
  };
  const shown = { list: watch("list", list), views: watch("views", views), missing: watch("missing", missing) };
  await vi.waitFor(() => expect(Object.values(shown).map(({ results }) => results.at(-1)?.status)).toEqual(["error", "error", "error"]));

  up = true;
  await shown.list.observer.refetch();

  await vi.waitFor(() => expect(shown.views.results.at(-1)).toEqual({ status: "success", data: "views" }));
  expect(missing).toHaveBeenCalledTimes(1);
});

test("a query counts as read since mount only once the server answers it: not for a write's answer put in the cache, and afresh for a new key", async () => {
  const client = createQueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
  const { result, rerender } = renderHook(({ id }) => useReadSinceMount(["record", id]), { wrapper, initialProps: { id: "acme" } });
  const settled = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

  act(() => client.setQueryData(["record", "acme"], { name: "Acme Two" }));
  await settled();
  expect(result.current).toBe(false);

  await act(() => client.fetchQuery({ queryKey: ["record", "acme"], queryFn: async () => ({ name: "Acme Two" }) }));
  await waitFor(() => expect(result.current).toBe(true));

  rerender({ id: "globex" });
  expect(result.current).toBe(false);
});
