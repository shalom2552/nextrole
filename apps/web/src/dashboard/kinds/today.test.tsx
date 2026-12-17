import { blockValues, copy, dayOf, defaultDashboard, type EntityRecord, formatClockRange, todayPath, type Widget } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { browserTimeZone } from "../../api/client";
import { createQueryClient } from "../../api/query-client";
import { fakeEntitiesApi, testRecord } from "../../entities/fake-api";
import { answerEmpty } from "../../notifications/fake-api";
import { testId } from "../../option-lists/fake-api";
import { UndoProvider } from "../../undo/undo";
import { drawWidgetsWide, soleCard } from "../fake-api";
import { widgetKinds } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";
import today from "./today";

const words = copy.dashboard.kinds.today;
const now = new Date(2026, 11, 11, 12);
const day = dayOf(now);
const local = (days: number, hours = 0, minutes = 0) => new Date(2026, 11, 11 + days, hours, minutes).toISOString();
const untimed = (days: number) => ({ at: `${dayOf(new Date(2026, 11, 11 + days))}T00:00:00.000Z`, timed: false, repeat: "never", days: [], anchor: null });

const task = (n: number, title: string, when: object | null, state = "open", made = n) =>
  ({ ...testRecord(n, { title, day: when, state, notes: null, links: [] }), createdAt: new Date(Date.UTC(2026, 10, 1, 0, made)).toISOString() }) as EntityRecord;
const block = (n: number, name: string, start: string, end: string, more: object = {}) => testRecord(n, { name, color: null, ...blockValues({ start, end }), ...more });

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
  return shown ? <WidgetFrame menu={soleCard} shown={{ widget: placed, kind: today, title: words.title }} /> : null;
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

test("Today is a known kind from its file alone, placed once, one column wide", () => {
  expect(widgetKinds).toContain(today);
  expect([today.several, today.width, today.words]).toEqual([false, 1, copy.dashboard.kinds.today]);
});

test("it lists today's Blocks only, in time order with their span, one from last night first, and no Task, tick or past day", async () => {
  renderToday({
    tasks: [task(1, "Call Nora", untimed(0)), task(2, "Renew the domain", untimed(-3))],
    blocks: [
      block(7, "Deep work", local(0, 14), local(0, 16)),
      block(8, "Yesterday", local(-1, 9), local(-1, 10)),
      block(9, "Late shift", local(-1, 23), local(0, 1)),
      block(10, "Tomorrow", local(1, 9), local(1, 10)),
    ],
  });
  const box = await region();

  await waitFor(() => expect(rowTitles(box)).toEqual(["Late shift", "Deep work"]));
  expect(rowLinks(box).map((link) => link.getAttribute("href"))).toEqual([`/calendar?view=day&day=${day}&block=${testId(9)}`, `/calendar?view=day&day=${day}&block=${testId(7)}`]);
  expect(rowLinks(box).map((link) => link.querySelector("[data-tone]")?.textContent)).toEqual([
    formatClockRange(local(-1, 23), local(0, 1), browserTimeZone()),
    formatClockRange(local(0, 14), local(0, 16), browserTimeZone()),
  ]);
  expect(within(box).queryAllByRole("checkbox")).toEqual([]);
  expect(box.querySelectorAll("li [data-slot=color-dot]")).toHaveLength(2);
});

test("a Block already over is muted, struck through never, and the next one is not", async () => {
  renderToday({ blocks: [block(7, "Standup", local(0, 9), local(0, 10)), block(8, "Deep work", local(0, 13), local(0, 15))] });
  const box = await region();
  await waitFor(() => expect(rowTitles(box)).toEqual(["Standup", "Deep work"]));

  const titleOf = (name: string) =>
    within(box)
      .getByRole("link", { name: new RegExp(name) })
      .querySelector("[data-slot=linked-row-title]") as HTMLElement;
  expect(titleOf("Standup").className).toContain("text-faint");
  expect(titleOf("Standup").className).not.toContain("line-through");
  expect(titleOf("Deep work").className).not.toContain("text-faint");
  expect(
    within(box)
      .getByRole("link", { name: /Standup/ })
      .querySelector("[data-tone]")
      ?.getAttribute("data-tone"),
  ).toBe("done");
});

const daily = (at: string) => ({ start: { at, timed: true, repeat: "daily", days: [], anchor: null } });

test("today's days of a repeating Block are listed, each opening the day it shows in the Calendar's Day view", async () => {
  renderToday({ blocks: [block(7, "Outreach", local(-5, 15), local(-5, 16), daily(local(-5, 15))), block(8, "Late reading", local(-5, 23), local(-4, 0, 30), daily(local(-5, 23)))] });
  const box = await region();

  await waitFor(() => expect(rowTitles(box)).toEqual(["Late reading", "Outreach", "Late reading"]));
  expect(rowLinks(box)[1]?.querySelector("[data-tone]")?.textContent).toBe(formatClockRange(local(0, 15), local(0, 16), browserTimeZone()));
  const yesterday = dayOf(new Date(2026, 11, 10));
  expect(rowLinks(box).map((link) => link.getAttribute("href"))).toEqual([
    `/calendar?view=day&day=${day}&block=${testId(8)}&on=${yesterday}`,
    `/calendar?view=day&day=${day}&block=${testId(7)}&on=${day}`,
    `/calendar?view=day&day=${day}&block=${testId(8)}&on=${day}`,
  ]);
});

test("Show 5 asks for five rows and the count line reads the server's total", async () => {
  renderToday({ blocks: Array.from({ length: 8 }, (_, n) => block(n + 1, `Block ${n + 1}`, local(0, 13 + n), local(0, 13 + n, 30))) }, { show: 5 });
  const box = await region();

  await waitFor(() => expect(rowTitles(box)).toEqual(["Block 1", "Block 2", "Block 3", "Block 4", "Block 5"]));
  expect(within(box).getByText(copy.dashboard.more(5, 8))).toBeDefined();
  expect(api.fetch.mock.calls.find(([url]) => String(url).startsWith(`${todayPath}?`))?.[0]).toBe(
    `${todayPath}?show=5&today=${day}&timeZone=${encodeURIComponent(browserTimeZone())}&weekStart=monday`,
  );
});

test("Open leads to the Calendar's Day view", async () => {
  renderToday({});
  const open = await screen.findByRole("link", { name: words.open(words.title) });
  expect(open.getAttribute("href")).toBe("/calendar?view=day");
});

test("with no Block today it says so in one line, with the way to the Calendar's Day view", async () => {
  renderToday({ tasks: [task(1, "Tidy the desk", untimed(0))], blocks: [block(2, "Yesterday", local(-1, 9), local(-1, 10))] });
  const box = await region();

  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(box.querySelectorAll("[data-slot=card-state] p")).toHaveLength(1);
  expect(within(box).getByRole("link", { name: words.openCalendar }).getAttribute("href")).toBe("/calendar?view=day");
});
