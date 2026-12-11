import { changeToast, blockValues, copy, dayOf, defaultDashboard, type EntityRecord, formatClock, formatClockRange, readDate, todayPath, type Widget } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { browserTimeZone } from "../../api/client";
import { createQueryClient } from "../../api/query-client";
import { fakeEntitiesApi, testRecord } from "../../entities/fake-api";
import { answerEmpty } from "../../notifications/fake-api";
import { testId } from "../../option-lists/fake-api";
import { UndoProvider } from "../../undo/undo";
import { drawWidgetsWide } from "../fake-api";
import { widgetKinds } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";
import today from "./today";

const words = copy.dashboard.kinds.today;
const now = new Date(2026, 11, 11, 12);
const day = dayOf(now);
const local = (days: number, hours = 0, minutes = 0) => new Date(2026, 11, 11 + days, hours, minutes).toISOString();
const untimed = (days: number) => ({ at: `${dayOf(new Date(2026, 11, 11 + days))}T00:00:00.000Z`, timed: false, repeat: "never", days: [], anchor: null });
const timed = (days: number, hours: number) => ({ at: local(days, hours), timed: true, repeat: "never", days: [], anchor: null });

const task = (n: number, title: string, when: object | null, state = "open", made = n) =>
  ({ ...testRecord(n, { title, day: when, state, notes: null, application: null, contact: null }), createdAt: new Date(Date.UTC(2026, 10, 1, 0, made)).toISOString() }) as EntityRecord;
const block = (n: number, name: string, start: string, end: string) => testRecord(n, { name, color: null, ...blockValues({ start, end }) });

let api: ReturnType<typeof fakeEntitiesApi>;
let narrowAgain = () => {};

beforeEach(() => {
  vi.useFakeTimers({ now, toFake: ["Date"] });
  narrowAgain = drawWidgetsWide();
});

afterEach(() => {
  narrowAgain();
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const widget = (options: Record<string, unknown> = {}): Widget => ({ id: testId(1), kind: today.slug, width: 1, home: "main", stack: 0, options });

let place: (shown: boolean) => void = () => {};

function Placed({ placed }: { placed: Widget }) {
  const [shown, setShown] = useState(true);
  place = setShown;
  return shown ? <WidgetFrame shown={{ widget: placed, kind: today, title: words.title }} /> : null;
}

function renderToday(records: { tasks?: EntityRecord[]; blocks?: EntityRecord[] }, options: Record<string, unknown> = {}) {
  const placed = widget(options);
  api = fakeEntitiesApi({ records, fallback: answerEmpty, dashboard: { ...defaultDashboard, widgets: [placed] } });
  vi.stubGlobal("fetch", api.fetch);
  const router = createRouter({ routeTree: createRootRoute({ component: () => <Placed placed={placed} /> }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  return (shown: boolean) => act(() => place(shown));
}

const region = () => screen.findByRole("region", { name: words.title });
const rowLinks = (box: HTMLElement) =>
  within(box)
    .queryAllByRole("link")
    .filter((link) => link.closest("li"));
const rowTitles = (box: HTMLElement) => rowLinks(box).map((link) => link.querySelector("[data-slot=linked-row-title]")?.textContent);
const todayReads = () => api.fetch.mock.calls.filter(([url]) => String(url).startsWith(`${todayPath}?`)).length;
const tickOf = (box: HTMLElement, title: string) => within(box).getByRole("checkbox", { name: title });

test("Today is a known kind from its file alone, placed once, one column wide", () => {
  expect(widgetKinds).toContain(today);
  expect([today.several, today.width, today.words]).toEqual([false, 1, copy.dashboard.kinds.today]);
});

test("it lists overdue open Tasks first with their day in red, then today's Tasks with no time, then Blocks with their span and timed Tasks by time", async () => {
  renderToday({
    tasks: [
      task(1, "Call Nora", timed(0, 8)),
      task(2, "Tidy the desk", untimed(0)),
      task(3, "Renew the domain", untimed(-3)),
      task(4, "Filed", untimed(0), "done"),
      task(5, "Tomorrow's", untimed(1)),
      task(6, "Someday", null),
    ],
    blocks: [block(7, "Deep work", local(0, 9), local(0, 11)), block(8, "Yesterday", local(-1, 9), local(-1, 10))],
  });
  const box = await region();

  await waitFor(() => expect(rowTitles(box)).toEqual(["Renew the domain", "Tidy the desk", "Call Nora", "Deep work"]));
  const links = rowLinks(box);
  expect(links.map((link) => link.getAttribute("href"))).toEqual([`/tasks/${testId(3)}`, `/tasks/${testId(2)}`, `/tasks/${testId(1)}`, `/blocks/${testId(7)}`]);
  const whens = links.map((link) => link.querySelector("[data-tone]"));
  expect(whens.map((when) => [when?.getAttribute("data-tone"), when?.textContent])).toEqual([
    ["overdue", readDate(untimed(-3).at.slice(0, 10), day)],
    ["due", ""],
    ["due", formatClock(local(0, 8), browserTimeZone())],
    ["due", formatClockRange(local(0, 9), local(0, 11), browserTimeZone())],
  ]);
  expect(
    within(box)
      .getAllByRole("checkbox")
      .map((tick) => tick.getAttribute("aria-label")),
  ).toEqual(["Renew the domain", "Tidy the desk", "Call Nora"]);
  expect(links[3]?.closest("li")?.querySelector("[role=checkbox]")).toBeNull();
});

test("a tick marks the Task done in one write, and the row stays in place, ticked and struck, until the next load; Undo is on the toast", async () => {
  renderToday({ tasks: [task(1, "Renew the domain", untimed(-3)), task(2, "Tidy the desk", untimed(0)), task(3, "Call Nora", timed(0, 8))] });
  const box = await region();
  await waitFor(() => expect(rowTitles(box)).toHaveLength(3));
  const reads = todayReads();

  fireEvent.click(tickOf(box, "Renew the domain"));

  const patches = () => api.writes.filter((write) => write.method === "PATCH");
  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(1)}`, body: { state: "done" } }]));
  await waitFor(() => expect(todayReads()).toBeGreaterThan(reads));
  await waitFor(() => expect(tickOf(box, "Renew the domain").getAttribute("aria-checked")).toBe("true"));
  expect(rowTitles(box)).toEqual(["Renew the domain", "Tidy the desk", "Call Nora"]);
  expect(
    within(box)
      .getByRole("link", { name: /Renew the domain/ })
      .querySelector("[data-slot=linked-row-title]")?.className,
  ).toContain("line-through");
  expect(within(box).queryByText(copy.dashboard.more(3, 3))).toBeNull();

  const toast = (await screen.findByText(changeToast({ kind: "done", thing: copy.terms.task }) as string)).closest("li") as HTMLElement;
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(api.fetch.mock.calls.some(([url]) => /^\/api\/changes\/.+\/undo$/.test(String(url)))).toBe(true));
});

test("two quick ticks keep both rows, ticked, when the first one's read answers before the second write lands", async () => {
  renderToday({ tasks: [task(1, "Renew the domain", untimed(-3)), task(2, "Tidy the desk", untimed(0)), task(3, "Call Nora", timed(0, 8))] });
  const box = await region();
  await waitFor(() => expect(rowTitles(box)).toHaveLength(3));
  const held = { release: () => {} };
  const second = new Promise<void>((resolve) => {
    held.release = resolve;
  });
  const rest = api.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH" && url.endsWith(testId(2))) await second;
    return rest(url, init);
  });
  const reads = todayReads();

  fireEvent.click(tickOf(box, "Renew the domain"));
  fireEvent.click(tickOf(box, "Tidy the desk"));
  await waitFor(() => expect(todayReads()).toBeGreaterThan(reads));
  await waitFor(() => expect(tickOf(box, "Renew the domain").getAttribute("aria-checked")).toBe("true"));
  expect(tickOf(box, "Tidy the desk").getAttribute("aria-checked")).toBe("true");
  const before = todayReads();
  await act(async () => held.release());

  await waitFor(() => expect(todayReads()).toBeGreaterThan(before));
  await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH")).toHaveLength(2));
  await act(async () => {});
  expect(rowTitles(box)).toEqual(["Renew the domain", "Tidy the desk", "Call Nora"]);
  expect(tickOf(box, "Renew the domain").getAttribute("aria-checked")).toBe("true");
  expect(tickOf(box, "Tidy the desk").getAttribute("aria-checked")).toBe("true");
});

test("a ticked row is gone the next time the Widget loads", async () => {
  const show = renderToday({ tasks: [task(1, "Renew the domain", untimed(-3)), task(2, "Tidy the desk", untimed(0))] });
  const box = await region();
  fireEvent.click(await waitFor(() => tickOf(box, "Renew the domain")));
  await waitFor(() => expect(tickOf(box, "Renew the domain").getAttribute("aria-checked")).toBe("true"));
  await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH")).toHaveLength(1));

  show(false);
  await waitFor(() => expect(screen.queryByRole("region", { name: words.title })).toBeNull());
  show(true);

  const again = await region();
  await waitFor(() => expect(rowTitles(again)).toEqual(["Tidy the desk"]));
});

test("a tick on a repeating Task writes its next date and leaves it open, and the row stays ticked in place until the next load", async () => {
  const daily = { ...untimed(0), repeat: "daily" };
  renderToday({ tasks: [task(1, "Check the job boards", daily), task(2, "Tidy the desk", untimed(0))] });
  const box = await region();
  await waitFor(() => expect(rowTitles(box)).toHaveLength(2));

  fireEvent.click(tickOf(box, "Check the job boards"));

  const patches = () => api.writes.filter((write) => write.method === "PATCH");
  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(1)}`, body: { day: { ...untimed(1), repeat: "daily" }, state: "open" } }]));
  expect(await screen.findByText(changeToast({ kind: "done", thing: copy.terms.task }) as string)).toBeDefined();
  await waitFor(() => expect(tickOf(box, "Check the job boards").getAttribute("aria-checked")).toBe("true"));
  expect(rowTitles(box)).toEqual(["Check the job boards", "Tidy the desk"]);
});

test("a repeating Task from before today shows once, red with its own day, and its tick moves it to tomorrow", async () => {
  renderToday({ tasks: [task(1, "Stretch", { ...untimed(-3), repeat: "daily" })] });
  const box = await region();
  await waitFor(() => expect(rowTitles(box)).toEqual(["Stretch"]));

  fireEvent.click(tickOf(box, "Stretch"));

  await waitFor(() =>
    expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([
      { method: "PATCH", url: `/api/entities/tasks/${testId(1)}`, body: { day: { ...untimed(1), repeat: "daily" }, state: "open" } },
    ]),
  );
});

test("ticking a done row again opens it in one write", async () => {
  renderToday({ tasks: [task(1, "Tidy the desk", untimed(0))] });
  const box = await region();
  fireEvent.click(await waitFor(() => tickOf(box, "Tidy the desk")));
  await waitFor(() => expect(tickOf(box, "Tidy the desk").getAttribute("aria-checked")).toBe("true"));
  await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH")).toHaveLength(1));

  fireEvent.click(tickOf(box, "Tidy the desk"));

  await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH").map((write) => write.body)).toEqual([{ state: "done" }, { state: "open" }]));
  await waitFor(() => expect(tickOf(box, "Tidy the desk").getAttribute("aria-checked")).toBe("false"));
  expect(rowTitles(box)).toEqual(["Tidy the desk"]);
});

test("Show 5 asks for five rows and the count line reads the server's total", async () => {
  renderToday({ tasks: Array.from({ length: 8 }, (_, n) => task(n + 1, `Task ${n + 1}`, untimed(0))) }, { show: 5 });
  const box = await region();

  await waitFor(() => expect(rowTitles(box)).toEqual(["Task 1", "Task 2", "Task 3", "Task 4", "Task 5"]));
  expect(within(box).getByText(copy.dashboard.more(5, 8))).toBeDefined();
  expect(api.fetch.mock.calls.find(([url]) => String(url).startsWith(`${todayPath}?`))?.[0]).toBe(
    `${todayPath}?show=5&today=${day}&timeZone=${encodeURIComponent(browserTimeZone())}&weekStart=monday`,
  );
});

test("Open leads to the Calendar", async () => {
  renderToday({});
  const open = await screen.findByRole("link", { name: words.open(words.title) });
  expect(open.getAttribute("href")).toBe("/calendar");
});

test("with nothing today it says how Tasks and Blocks get here, and New Task starts on today", async () => {
  renderToday({ tasks: [task(1, "Filed", untimed(0), "done"), task(2, "Someday", null)] });
  const box = await region();

  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(within(box).getByText(words.empty.description)).toBeDefined();
  const add = within(box).getByRole("link", { name: copy.records.page.new(copy.terms.task) });
  expect(add.getAttribute("href")).toBe(`/tasks/new?day=${day}`);
});
