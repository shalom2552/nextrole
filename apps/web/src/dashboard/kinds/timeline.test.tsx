import { blockValues, copy, datedPath, dayOf, defaultDashboard, type EntityRecord, type Widget } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { createQueryClient } from "../../api/query-client";
import { fakeEntitiesApi, testRecord } from "../../entities/fake-api";
import { answerEmpty } from "../../notifications/fake-api";
import { testId } from "../../option-lists/fake-api";
import { UndoProvider } from "../../undo/undo";
import { drawWidgetsWide } from "../fake-api";
import { isPickOption, readOptions } from "../kind";
import { widgetKinds } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";
import timeline from "./timeline";

const words = copy.dashboard.kinds.timeline;
const now = new Date(2026, 11, 11, 12, 30);
const day = dayOf(now);
const local = (days: number, hours = 0) => new Date(2026, 11, 11 + days, hours).toISOString();
const untimed = (days: number) => ({ at: `${dayOf(new Date(2026, 11, 11 + days))}T00:00:00.000Z`, timed: false, repeat: "never", days: [], anchor: null });
const task = (n: number, title: string, when: object) => testRecord(n, { title, day: when, state: "open", notes: null, application: null, contact: null }) as EntityRecord;
const block = (n: number, name: string, start: string, end: string) => testRecord(n, { name, color: null, ...blockValues({ start, end }) });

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

const widgetWith = (options: Widget["options"]): Widget => ({ id: testId(1), kind: timeline.slug, width: 1, home: "main", stack: 0, options });

function renderTimeline(records: { tasks?: EntityRecord[]; blocks?: EntityRecord[] }, options: Widget["options"] = {}) {
  const widget = widgetWith(options);
  const api = fakeEntitiesApi({ records, fallback: answerEmpty, dashboard: { ...defaultDashboard, widgets: [widget] } });
  vi.stubGlobal("fetch", api.fetch);
  const router = createRouter({
    routeTree: createRootRoute({ component: () => <WidgetFrame shown={{ widget, kind: timeline, title: words.title }} /> }),
    history: createMemoryHistory(),
  });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  return { api, router };
}

const region = () => screen.findByRole("region", { name: words.title });
const items = (box: HTMLElement) => [...box.querySelectorAll("[data-slot=calendar-item]")].map((item) => item.getAttribute("aria-label")?.split(",")[0]);

test("Timeline is a known kind from its file alone, placed once, one column wide", () => {
  expect(widgetKinds).toContain(timeline);
  expect([timeline.several, timeline.width, timeline.words]).toEqual([false, 1, words]);
});

test("it reads today only and draws today's column, with today's Blocks and no Task, and no head band", async () => {
  const { api } = renderTimeline({
    tasks: [task(1, "Call Nora", untimed(0))],
    blocks: [block(7, "Deep work", local(0, 14), local(0, 16)), block(8, "Yesterday", local(-1, 9), local(-1, 10)), block(9, "Tomorrow", local(1, 9), local(1, 10))],
  });
  const box = await region();

  await waitFor(() => expect(items(box)).toEqual(["Deep work"]));
  expect([...box.querySelectorAll("fieldset[data-day]")].map((column) => column.getAttribute("data-day"))).toEqual([day]);
  expect(box.querySelector("[data-slot=calendar-head]")).toBeNull();
  expect(within(box).queryByRole("checkbox")).toBeNull();
  const reads = vi
    .mocked(api.fetch)
    .mock.calls.map(([url]) => String(url))
    .filter((url) => url.startsWith(datedPath));
  expect(reads.map((url) => new URLSearchParams(url.split("?")[1])).map((query) => [query.get("from"), query.get("to")])).toEqual([[day, day]]);
});

test("it is read-only: a press on empty time opens the Day view, makes no draft and writes nothing", async () => {
  const { api, router } = renderTimeline({ blocks: [block(7, "Deep work", local(0, 14), local(0, 16))] });
  const box = await region();
  await waitFor(() => expect(items(box)).toEqual(["Deep work"]));

  fireEvent.click(box.querySelector(`fieldset[data-day="${day}"]`) as HTMLElement);

  await waitFor(() => expect(router.state.location.pathname).toBe("/calendar"));
  expect(router.state.location.search).toEqual({ view: "day", day });
  expect(box.querySelector("[data-slot=calendar-draft]")).toBeNull();
  expect(api.writes).toEqual([]);
});

test("a press on a Block opens it in the Calendar's Day view", async () => {
  const { router } = renderTimeline({ blocks: [block(7, "Deep work", local(0, 14), local(0, 16))] });
  const box = await region();
  await waitFor(() => expect(items(box)).toEqual(["Deep work"]));

  fireEvent.click(box.querySelector("[data-slot=calendar-item]") as HTMLElement);

  await waitFor(() => expect(router.state.location.pathname).toBe("/calendar"));
  expect(router.state.location.search).toEqual({ view: "day", day, block: testId(7) });
});

test("its link opens the Calendar's Day view", async () => {
  renderTimeline({});
  const box = await region();
  expect(
    within(box)
      .getByRole("link", { name: words.open(words.title) })
      .getAttribute("href"),
  ).toBe("/calendar?view=day");
});

test("Size in its menu offers Compact, Tall and Full Day, and a Timeline saved before Size reads Compact", () => {
  const size = timeline.options.size;
  expect(isPickOption(size) && [size.label, size.choices.map((choice) => choice.label)]).toEqual([words.size, [words.sizes.compact, words.sizes.tall, words.sizes.day]]);
  expect(readOptions(timeline, {})).toEqual({ size: "compact" });
});

test("Compact and Tall keep the hours scrolling inside on a wide screen, Tall twice as high; Full Day fits the day with no scroll", async () => {
  const look = async (size: string) => {
    renderTimeline({ blocks: [block(7, "Deep work", local(0, 14), local(0, 16))] }, { size });
    const box = await region();
    await waitFor(() => expect(items(box)).toEqual(["Deep work"]));
    const frame = box.querySelector<HTMLElement>("[data-slot=widget-timeline]") as HTMLElement;
    const seen = {
      height: [...frame.classList].find((name) => name.startsWith("h-")),
      scroll: box.querySelector("[data-slot=calendar-scroller]")?.className.match(/overflow-y-\w+/)?.[0],
      fits: box.querySelector("[data-slot=calendar]")?.hasAttribute("data-fits"),
    };
    cleanup();
    return seen;
  };
  expect(await look("compact")).toEqual({ height: "h-widget-timeline", scroll: "overflow-y-auto", fits: false });
  expect(await look("tall")).toEqual({ height: "h-widget-timeline-tall", scroll: "overflow-y-auto", fits: false });
  expect(await look("day")).toEqual({ height: "h-widget-timeline-tall", scroll: "overflow-y-hidden", fits: true });
});
