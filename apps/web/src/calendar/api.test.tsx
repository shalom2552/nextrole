import { type BlockTimes, blockType, blockValues, changeToast, copy, type DatedAnswer, type DatedItem, type DatedRange, settingDefaults } from "@nextrole/shared";
import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { notificationsKey, searchKey } from "../api/keys";
import { recordKey } from "../entities/api";
import { type DatedWeek, datedKey, itemValues, useBlockWrites, useDated } from "./api";

const range = { from: "2026-12-07", to: "2026-12-13", timeZone: "UTC", weekStart: "monday" } satisfies DatedRange;
const nextWeek = { from: "2026-12-14", to: "2026-12-20", timeZone: "UTC", weekStart: "monday" } satisfies DatedRange;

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
let pending: { id: string; answer: (ok: boolean) => void }[];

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
      if (url.pathname === "/api/settings") return json(settingDefaults);
      calls.push({ method, url: url.pathname, ...(body === undefined ? {} : { body }) });
      if (url.pathname === "/api/dated") return json({ items: itemsOn(url.searchParams.get("from") ?? "", url.searchParams.get("to") ?? ""), more: {}, overdueMore: [] });
      if (method === "GET") return json({});
      const id = url.pathname.split("/").at(-1) ?? "";
      const was = server.get(id) ?? { start: "", end: "" };
      const times = { start: body?.start?.at ?? was.start, end: body?.end ?? was.end };
      const ok = await new Promise<boolean>((answer) => pending.push({ id, answer }));
      if (!ok) return json({ message: "The server is busy." }, 500);
      if (method === "DELETE") server.delete(id);
      else server.set(id, times);
      const item = [outreach, prep].find((each) => each.id === id);
      return json({ data: { id, createdAt: "", updatedAt: "", archivedAt: null, values: { name: item?.title, color: null, ...blockValues(times) } }, change: { id: `c-${id}`, label: method } });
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
  client.setQueryData<DatedWeek>(datedKey(nextWeek), { items: [], more: {}, overdueMore: [], range: nextWeek });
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
const deletes = () => calls.filter((call) => call.method === "DELETE");
const answer = async (ok = true, id?: string) => {
  const of = () => pending.findIndex((each) => id === undefined || each.id === id);
  await waitFor(() => expect(of()).toBeGreaterThan(-1));
  await act(async () => pending.splice(of(), 1)[0]?.answer(ok));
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

test("once the week is read the weeks around it are read ahead, and a move updates them without reading them again", async () => {
  const lastWeek = { from: "2026-11-30", to: "2026-12-06", timeZone: "UTC", weekStart: "monday" } satisfies DatedRange;
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
  const ahead = [lastWeek, nextWeek];
  const hook = renderHook(
    () => {
      useDated(range, ahead);
      return useBlockWrites();
    },
    { wrapper },
  );
  await waitFor(() => expect(client.getQueryData(datedKey(nextWeek))).toBeDefined());
  expect(reads().map((call) => call.url)).toEqual(["/api/dated", "/api/dated", "/api/dated"]);
  expect(client.getQueryData(datedKey(lastWeek))).toBeDefined();
  calls.length = 0;
  const moved = { start: "2026-12-15T10:00:00.000Z", end: "2026-12-15T11:00:00.000Z" };

  act(() => hook.result.current.place(outreach, moved));
  await answer();
  await waitFor(() => expect(reads()).toHaveLength(1));
  await settle();

  expect(reads()).toHaveLength(1);
  expect(cached(client, nextWeek)).toEqual([["b1", moved.start, moved.end]]);
  expect(client.getQueryState(datedKey(nextWeek))?.isInvalidated).toBe(true);
});

test("a rename reads an open Search again, with the week", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrapper = ({ children }: { children: ReactNode }) => createElement(QueryClientProvider, { client }, children);
  const hook = renderHook(
    () => {
      useDated(range);
      useQuery({ queryKey: [...searchKey, "blocks", "out"], queryFn: read("/api/search") });
      return useBlockWrites();
    },
    { wrapper },
  );
  await waitFor(() => expect(reads()).toHaveLength(2));
  calls.length = 0;

  act(() => void hook.result.current.save(outreach.id, { name: "Outreach Calls" }, itemValues(outreach)));
  await answer();
  await waitFor(() => expect(reads()).toHaveLength(2));
  await settle();

  expect(
    reads()
      .map((call) => call.url)
      .sort(),
  ).toEqual(["/api/dated", "/api/search"]);
});

test("a move or a delete marks a closed Search stale, so the move reads only the week", async () => {
  const { client, writes } = await loaded();
  const search = [...searchKey, "blocks", "out"];
  client.setQueryData(search, { pages: [[]], pageParams: [0] });

  act(() => writes().place(outreach, { start: "2026-12-07T15:00:00.000Z", end: "2026-12-07T16:00:00.000Z" }));
  await answer();
  await waitFor(() => expect(reads()).toHaveLength(1));
  await settle();
  expect(reads()).toEqual([{ method: "GET", url: "/api/dated" }]);
  expect(client.getQueryState(search)?.isInvalidated).toBe(true);

  client.setQueryData(search, { pages: [[]], pageParams: [0] });
  act(() => writes().remove(prep.id, itemValues(prep)));
  await answer();
  await waitFor(() => expect(client.getQueryState(search)?.isInvalidated).toBe(true));
});

test("a resize sends only the new end and says the Block was resized; a move says it moved", async () => {
  const { writes } = await loaded();
  const said = vi.spyOn(toast, "message");

  act(() => writes().place(outreach, { start: outreach.at ?? "", end: "2026-12-07T10:30:00.000Z" }));

  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: "/api/entities/blocks/b1", body: { end: "2026-12-07T10:30:00.000Z" } }]));
  await answer();
  await waitFor(() => expect(JSON.stringify(said.mock.calls.at(-1)?.[0])).toContain(changeToast({ kind: "resized", thing: copy.terms.block })));

  act(() => writes().place(prep, { start: "2026-12-08T15:00:00.000Z", end: "2026-12-08T16:00:00.000Z" }));
  await waitFor(() => expect(patches()).toHaveLength(2));
  await answer();
  await waitFor(() => expect(JSON.stringify(said.mock.calls.at(-1)?.[0])).toContain(changeToast({ kind: "moved", thing: copy.terms.block })));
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

const first = { start: "2026-12-07T15:00:00.000Z", end: "2026-12-07T16:00:00.000Z" };
const firstPlace = { ...outreach, at: first.start, end: first.end };

test("a second move of one Block is sent once the first answers, and the first answer never shows the first place again", async () => {
  const { client, writes } = await loaded();
  const second = { start: "2026-12-09T08:00:00.000Z", end: "2026-12-09T09:00:00.000Z" };

  act(() => writes().place(outreach, first));
  await waitFor(() => expect(patches()).toHaveLength(1));
  act(() => writes().place(firstPlace, second));
  await waitFor(() =>
    expect(cached(client)).toEqual([
      ["b1", second.start, second.end],
      ["b2", prep.at, prep.end],
    ]),
  );
  expect(patches()).toHaveLength(1);

  await answer();
  await settle();
  expect(cached(client)).toEqual([
    ["b1", second.start, second.end],
    ["b2", prep.at, prep.end],
  ]);
  await waitFor(() => expect(patches().map((call) => call.body)).toEqual([blockValues(first), blockValues(second)]));
  expect(reads()).toEqual([]);

  await answer();
  await waitFor(() => expect(reads()).toHaveLength(1));
  await settle();
  expect(cached(client)).toEqual([
    ["b1", second.start, second.end],
    ["b2", prep.at, prep.end],
  ]);
});

test("a delete during a pending move keeps the Block deleted when the move answers, and is sent after it", async () => {
  const { client, writes } = await loaded();

  act(() => writes().place(outreach, first));
  await waitFor(() => expect(patches()).toHaveLength(1));
  act(() => writes().remove(outreach.id, itemValues(firstPlace)));
  await waitFor(() => expect(cached(client)).toEqual([["b2", prep.at, prep.end]]));
  expect(deletes()).toEqual([]);

  await answer();
  await settle();
  expect(cached(client)).toEqual([["b2", prep.at, prep.end]]);
  await waitFor(() => expect(deletes()).toEqual([{ method: "DELETE", url: "/api/entities/blocks/b1" }]));

  await answer();
  await waitFor(() => expect(reads().length).toBeGreaterThan(0));
  await settle();
  expect(cached(client)).toEqual([["b2", prep.at, prep.end]]);
});

test("a move that fails after its Block was deleted shows no error, and the delete is still sent", async () => {
  const { client, writes } = await loaded();
  const failed = vi.spyOn(toast, "error");

  act(() => writes().place(outreach, first));
  await waitFor(() => expect(patches()).toHaveLength(1));
  act(() => writes().remove(outreach.id, itemValues(firstPlace)));
  await answer(false);
  await waitFor(() => expect(deletes()).toHaveLength(1));
  await answer();
  await settle();

  expect(cached(client)).toEqual([["b2", prep.at, prep.end]]);
  expect(failed).not.toHaveBeenCalled();
});

test("a delete that answers while another Block's move is pending reads the week again only after the move answers", async () => {
  const { client, writes } = await loaded();

  act(() => writes().place(outreach, first));
  await waitFor(() => expect(patches()).toHaveLength(1));
  act(() => writes().remove(prep.id, itemValues(prep)));
  await waitFor(() => expect(deletes()).toHaveLength(1));
  await answer(true, prep.id);
  await settle();
  expect(reads()).toEqual([]);
  expect(cached(client)).toEqual([["b1", first.start, first.end]]);

  await answer(true, outreach.id);
  await waitFor(() => expect(reads().length).toBeGreaterThan(0));
  await settle();
  expect(cached(client)).toEqual([["b1", first.start, first.end]]);
});

test("a failed delete puts the Block back where it was last answered, with an error", async () => {
  const { client, writes } = await loaded();
  const failed = vi.spyOn(toast, "error");

  act(() => writes().remove(outreach.id, itemValues(outreach)));
  await waitFor(() => expect(cached(client)).toEqual([["b2", prep.at, prep.end]]));
  await answer(false);
  await settle();

  expect(cached(client)).toEqual([
    ["b1", outreach.at, outreach.end],
    ["b2", prep.at, prep.end],
  ]);
  expect(failed).toHaveBeenCalledTimes(1);
});
