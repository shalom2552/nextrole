import { type BlockTimes, blockType, blockValues, copy, type DatedAnswer, type DatedItem } from "@nextrole/shared";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { notificationsKey } from "../api/keys";
import { recordKey } from "../entities/api";
import { datedKey, useBlockWrites, useDated } from "./api";

const range = { from: "2026-12-07", to: "2026-12-13", timeZone: "UTC" };
const nextWeek = { from: "2026-12-14", to: "2026-12-20", timeZone: "UTC" };

const block = (id: string, title: string, start: string, end: string): DatedItem => ({ type: "blocks", id, title, field: "start", day: start.slice(0, 10), at: start, end, color: null });

const outreach = block("b1", "Outreach", "2026-12-07T09:00:00.000Z", "2026-12-07T10:00:00.000Z");
const prep = block("b2", "Interview Prep", "2026-12-08T13:00:00.000Z", "2026-12-08T14:00:00.000Z");

interface Call {
  method: string;
  url: string;
  body?: unknown;
}

let server: Map<string, BlockTimes>;
let calls: Call[];
let pending: { id: string; times: BlockTimes; answer: (ok: boolean) => void }[];

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

function itemsOn(from: string, to: string): DatedItem[] {
  return [outreach, prep].flatMap((item) => {
    const times = server.get(item.id);
    if (!times || times.start.slice(0, 10) < from || times.start.slice(0, 10) > to) return [];
    return [{ ...item, day: times.start.slice(0, 10), at: times.start, end: times.end }];
  });
}

beforeEach(() => {
  server = new Map([outreach, prep].map((item) => [item.id, { start: item.at ?? "", end: item.end ?? "" }]));
  calls = [];
  pending = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (path: string, init?: RequestInit) => {
      const url = new URL(path, "http://test");
      const method = init?.method ?? "GET";
      const body = init?.body ? JSON.parse(String(init.body)) : undefined;
      calls.push({ method, url: url.pathname, ...(body === undefined ? {} : { body }) });
      if (url.pathname === "/api/dated") return json({ items: itemsOn(url.searchParams.get("from") ?? "", url.searchParams.get("to") ?? ""), more: {} });
      if (method === "GET") return json({});
      const id = url.pathname.split("/").at(-1) ?? "";
      const was = server.get(id) ?? { start: "", end: "" };
      const times = { start: body?.start?.at ?? was.start, end: body?.end ?? was.end };
      const ok = await new Promise<boolean>((answer) => pending.push({ id, times, answer }));
      if (!ok) return json({ message: "The server is busy." }, 500);
      server.set(id, times);
      const item = [outreach, prep].find((each) => each.id === id);
      return json({ data: { id, createdAt: "", updatedAt: "", archivedAt: null, values: { name: item?.title, color: null, ...blockValues(times) } }, change: { id: `c-${id}`, label: "Moved" } });
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const read = (path: string) => () => fetch(path).then((response) => response.json());

function renderWrites() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
  const hook = renderHook(
    () => {
      useDated(range);
      useQuery({ queryKey: recordKey(blockType, outreach.id), queryFn: read(`/api/entities/blocks/${outreach.id}`) });
      useQuery({ queryKey: notificationsKey, queryFn: read("/api/notifications") });
      return useBlockWrites();
    },
    { wrapper },
  );
  client.setQueryData<DatedAnswer>(datedKey(nextWeek), { items: [], more: {} });
  return { client, writes: () => hook.result.current };
}

async function loaded() {
  const shown = renderWrites();
  await waitFor(() => expect(shown.client.getQueryData<DatedAnswer>(datedKey(range))?.items).toHaveLength(2));
  await waitFor(() => expect(reads()).toHaveLength(3));
  calls.length = 0;
  return shown;
}

const cached = (client: QueryClient, week = range) =>
  (client.getQueryData<DatedAnswer>(datedKey(week))?.items ?? []).map((item) => [item.id, item.at, item.end]).sort(([a], [b]) => String(a).localeCompare(String(b)));
const reads = () => calls.filter((call) => call.method === "GET");
const patches = () => calls.filter((call) => call.method === "PATCH");
const answer = async (ok = true) => {
  await waitFor(() => expect(pending.length).toBeGreaterThan(0));
  await act(async () => pending.shift()?.answer(ok));
};
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 0)));

test("a drop moves the Block in every cached week at once and sends one PATCH of its start and end, with no toast", async () => {
  const { client, writes } = await loaded();
  const success = vi.spyOn(toast, "success");
  const moved = { start: "2026-12-15T10:00:00.000Z", end: "2026-12-15T11:00:00.000Z" };

  act(() => writes().place(outreach, moved));

  await waitFor(() => expect(cached(client)).toEqual([["b2", prep.at, prep.end]]));
  expect(cached(client, nextWeek)).toEqual([["b1", moved.start, moved.end]]);
  expect(patches()).toEqual([{ method: "PATCH", url: "/api/entities/blocks/b1", body: blockValues(moved) }]);
  await answer();
  await settle();
  expect(cached(client, nextWeek)).toEqual([["b1", moved.start, moved.end]]);
  expect(success).not.toHaveBeenCalled();
});

test("a saved move reads again only the dated weeks, not the open Block or the bell", async () => {
  const { writes } = await loaded();

  act(() => writes().place(outreach, { start: "2026-12-07T15:00:00.000Z", end: "2026-12-07T16:00:00.000Z" }));
  await answer();

  await waitFor(() => expect(reads()).toHaveLength(1));
  await settle();
  expect(reads()).toEqual([{ method: "GET", url: "/api/dated" }]);
});

test("a resize sends only the new end", async () => {
  const { writes } = await loaded();

  act(() => writes().place(outreach, { start: outreach.at ?? "", end: "2026-12-07T10:30:00.000Z" }));

  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: "/api/entities/blocks/b1", body: { end: "2026-12-07T10:30:00.000Z" } }]));
  await answer();
});

test("a failed drop puts the Block back where it was with an error toast, and leaves another drop in place", async () => {
  const { client, writes } = await loaded();
  const failed = vi.spyOn(toast, "error");
  const moved = { start: "2026-12-07T15:00:00.000Z", end: "2026-12-07T16:00:00.000Z" };
  const prepMoved = { start: "2026-12-09T08:00:00.000Z", end: "2026-12-09T09:00:00.000Z" };

  act(() => writes().place(outreach, moved));
  await waitFor(() => expect(patches()).toHaveLength(1));
  act(() => writes().place(prep, prepMoved));
  await waitFor(() => expect(patches()).toHaveLength(2));
  await answer(true);
  await answer(false);
  await settle();

  expect(cached(client)).toEqual([
    ["b1", moved.start, moved.end],
    ["b2", prep.at, prep.end],
  ]);
  expect(failed).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(failed.mock.calls[0]?.[0])).toContain(copy.records.blocks.moveError(prep.title));
});

test("two quick drops both stay where dropped, and the week is read again once, after the last one answers", async () => {
  const { client, writes } = await loaded();
  const first = { start: "2026-12-07T15:00:00.000Z", end: "2026-12-07T16:00:00.000Z" };
  const second = { start: "2026-12-09T08:00:00.000Z", end: "2026-12-09T09:00:00.000Z" };

  act(() => writes().place(outreach, first));
  await waitFor(() => expect(patches()).toHaveLength(1));
  act(() => writes().place(prep, second));
  await waitFor(() => expect(patches()).toHaveLength(2));
  await answer();
  await settle();
  expect(reads()).toEqual([]);
  expect(cached(client)).toEqual([
    ["b1", first.start, first.end],
    ["b2", second.start, second.end],
  ]);
  await answer();

  await waitFor(() => expect(reads()).toHaveLength(1));
  await settle();
  expect(reads()).toHaveLength(1);
  expect(cached(client)).toEqual([
    ["b1", first.start, first.end],
    ["b2", second.start, second.end],
  ]);
});

test("a write that answers during a drag reads the week again only once the drag ends", async () => {
  const { writes } = await loaded();

  act(() => writes().place(outreach, { start: "2026-12-07T15:00:00.000Z", end: "2026-12-07T16:00:00.000Z" }));
  await waitFor(() => expect(patches()).toHaveLength(1));
  const release = writes().pause();
  await answer();
  await settle();
  expect(reads()).toEqual([]);

  act(() => release());
  await waitFor(() => expect(reads()).toHaveLength(1));
});

test("a drop as a drag ends reads the week once, after its write", async () => {
  const { writes } = await loaded();

  act(() => writes().place(outreach, { start: "2026-12-07T15:00:00.000Z", end: "2026-12-07T16:00:00.000Z" }));
  await waitFor(() => expect(patches()).toHaveLength(1));
  const release = writes().pause();
  await answer();
  act(() => {
    writes().place(prep, { start: "2026-12-09T08:00:00.000Z", end: "2026-12-09T09:00:00.000Z" });
    release();
  });
  await waitFor(() => expect(patches()).toHaveLength(2));
  await settle();
  expect(reads()).toEqual([]);
  await answer();

  await waitFor(() => expect(reads()).toHaveLength(1));
  await settle();
  expect(reads()).toHaveLength(1);
});
