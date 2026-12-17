import { changeToast, copy, dayOf, defaultDashboard, type EntityRecord, openTasksPath, readDate, repeatWords, type Widget, whenDay } from "@nextrole/shared";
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
import { drawWidgetsWide, soleCard } from "../fake-api";
import { widgetKinds } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";
import tasks from "./tasks";

const words = copy.dashboard.kinds.tasks;
const now = new Date(2026, 11, 11, 12);
const day = dayOf(now);
const local = (days: number, hours = 0) => new Date(2026, 11, 11 + days, hours).toISOString();
const dayIn = (days: number) => dayOf(new Date(2026, 11, 11 + days));
const untimed = (days: number) => ({ at: `${dayIn(days)}T00:00:00.000Z`, timed: false, repeat: "never", days: [], anchor: null });
const timed = (days: number, hours: number) => ({ at: local(days, hours), timed: true, repeat: "never", days: [], anchor: null });

const task = (n: number, title: string, when: object | null, state = "open") =>
  ({ ...testRecord(n, { title, day: when, state, notes: null, links: [] }), createdAt: new Date(Date.UTC(2026, 10, 1, 0, n)).toISOString() }) as EntityRecord;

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

const widget = (options: Record<string, unknown> = {}): Widget => ({ id: testId(1), kind: tasks.slug, width: 1, home: "main", stack: 0, options });

let place: (shown: boolean) => void = () => {};

function Placed({ placed }: { placed: Widget }) {
  const [shown, setShown] = useState(true);
  place = setShown;
  return shown ? <WidgetFrame menu={soleCard} shown={{ widget: placed, kind: tasks, title: words.title }} /> : null;
}

function renderTasks(records: EntityRecord[], options: Record<string, unknown> = {}) {
  const placed = widget(options);
  api = fakeEntitiesApi({ records: { tasks: records }, fallback: answerEmpty, dashboard: { ...defaultDashboard, widgets: [placed] } });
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
const reads = () => api.fetch.mock.calls.filter(([url]) => String(url).startsWith(`${openTasksPath}?`)).length;
const patches = () => api.writes.filter((write) => write.method === "PATCH");
const tickOf = (box: HTMLElement, title: string) => within(box).getByRole("checkbox", { name: title });
const whenOf = (box: HTMLElement, title: string) =>
  within(box)
    .getByRole("link", { name: new RegExp(title) })
    .querySelector("[data-tone]");

test("Tasks is a known kind from its file alone, placed once, one column wide", () => {
  expect(widgetKinds).toContain(tasks);
  expect([tasks.several, tasks.width, tasks.words]).toEqual([false, 1, words]);
});

test("it lists open Tasks overdue first in red, then by day with no time before a time, and no date last, each with a tick", async () => {
  renderTasks([
    task(1, "Someday", null),
    task(2, "Later", untimed(9)),
    task(3, "Call Nora", timed(0, 9)),
    task(4, "Tidy the desk", untimed(0)),
    task(5, "Renew the domain", untimed(-3)),
    task(6, "Filed", untimed(0), "done"),
  ]);
  const box = await region();

  await waitFor(() => expect(rowTitles(box)).toEqual(["Renew the domain", "Tidy the desk", "Call Nora", "Later", "Someday"]));
  expect(rowLinks(box).map((link) => link.getAttribute("href"))).toEqual([5, 4, 3, 2, 1].map((n) => `/tasks/${testId(n)}`));
  expect(
    ["Renew the domain", "Tidy the desk", "Call Nora", "Later", "Someday"].map((title) => {
      const when = whenOf(box, title);
      return [when?.getAttribute("data-tone"), when?.textContent];
    }),
  ).toEqual([
    ["overdue", readDate(dayIn(-3), day)],
    ["due", readDate(dayIn(0), day)],
    ["due", readDate(local(0, 9), day, { time: true })],
    ["due", readDate(dayIn(9), day)],
    ["due", ""],
  ]);
  expect(
    within(box)
      .getAllByRole("checkbox")
      .map((tick) => tick.getAttribute("aria-label")),
  ).toEqual(["Renew the domain", "Tidy the desk", "Call Nora", "Later", "Someday"]);
});

test("a tick marks the Task done in one write, the row stays in place, ticked and struck, and Undo is on the toast", async () => {
  renderTasks([task(1, "Renew the domain", untimed(-3)), task(2, "Tidy the desk", untimed(0)), task(3, "Someday", null)]);
  const box = await region();
  await waitFor(() => expect(rowTitles(box)).toHaveLength(3));
  const before = reads();

  fireEvent.click(tickOf(box, "Tidy the desk"));

  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(2)}`, body: { state: "done" } }]));
  await waitFor(() => expect(reads()).toBeGreaterThan(before));
  await waitFor(() => expect(tickOf(box, "Tidy the desk").getAttribute("aria-checked")).toBe("true"));
  expect(rowTitles(box)).toEqual(["Renew the domain", "Tidy the desk", "Someday"]);
  expect(
    within(box)
      .getByRole("link", { name: /Tidy the desk/ })
      .querySelector("[data-slot=linked-row-title]")?.className,
  ).toContain("line-through");

  const toast = (await screen.findByText(changeToast({ kind: "done", thing: copy.terms.task }) as string)).closest("li") as HTMLElement;
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(api.fetch.mock.calls.some(([url]) => /^\/api\/changes\/.+\/undo$/.test(String(url)))).toBe(true));
});

test("a tick on a repeating Task writes its next date and keeps it open, and the row keeps its place showing that date", async () => {
  const daily = { ...untimed(0), repeat: "daily" };
  renderTasks([task(1, "Check the job boards", daily), task(2, "Tidy the desk", untimed(0)), task(3, "Later", untimed(4))]);
  const box = await region();
  await waitFor(() => expect(rowTitles(box)).toEqual(["Check the job boards", "Tidy the desk", "Later"]));
  const said = repeatWords({ ...daily, repeat: "daily" }, whenDay(daily)) as string;
  expect(within(box).getByRole("img", { name: said })).toBeDefined();
  expect(within(box).queryByText(said)).toBeNull();
  const before = reads();

  fireEvent.click(tickOf(box, "Check the job boards"));

  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(1)}`, body: { day: { ...untimed(1), repeat: "daily" }, state: "open" } }]));
  await waitFor(() => expect(reads()).toBeGreaterThan(before));
  await waitFor(() => expect(whenOf(box, "Check the job boards")?.textContent).toBe(readDate(dayIn(1), day)));
  expect(rowTitles(box)).toEqual(["Check the job boards", "Tidy the desk", "Later"]);
});

test("a ticked row is gone the next time the Widget loads", async () => {
  const show = renderTasks([task(1, "Renew the domain", untimed(-3)), task(2, "Tidy the desk", untimed(0))]);
  const box = await region();
  fireEvent.click(await waitFor(() => tickOf(box, "Renew the domain")));
  await waitFor(() => expect(tickOf(box, "Renew the domain").getAttribute("aria-checked")).toBe("true"));
  await waitFor(() => expect(patches()).toHaveLength(1));

  show(false);
  await waitFor(() => expect(screen.queryByRole("region", { name: words.title })).toBeNull());
  show(true);

  const again = await region();
  await waitFor(() => expect(rowTitles(again)).toEqual(["Tidy the desk"]));
});

test("Show 5 draws five rows from one read in the browser's zone, and the count line reads the server's total", async () => {
  renderTasks(
    Array.from({ length: 8 }, (_, n) => task(n + 1, `Task ${n + 1}`, untimed(0))),
    { show: 5 },
  );
  const box = await region();

  await waitFor(() => expect(rowTitles(box)).toEqual(["Task 1", "Task 2", "Task 3", "Task 4", "Task 5"]));
  expect(within(box).getByText(copy.dashboard.more(5, 8))).toBeDefined();
  expect(api.fetch.mock.calls.filter(([url]) => String(url).startsWith(`${openTasksPath}?`)).map(([url]) => url)).toEqual([`${openTasksPath}?timeZone=${encodeURIComponent(browserTimeZone())}`]);
});

test("Open leads to the Tasks page", async () => {
  renderTasks([]);
  const open = await screen.findByRole("link", { name: words.open(words.title) });
  expect(open.getAttribute("href")).toBe("/tasks");
});

test("with no open Task it says so, and New Task is the way to add one", async () => {
  renderTasks([task(1, "Filed", untimed(0), "done")]);
  const box = await region();

  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(within(box).getByText(words.empty.description)).toBeDefined();
  expect(
    within(box)
      .getByRole("link", { name: copy.records.page.new(copy.terms.task) })
      .getAttribute("href"),
  ).toBe("/tasks/new");
});
