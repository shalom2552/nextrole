import {
  changeToast,
  copy,
  dayOf,
  emptyEntityValues,
  type EntityRecord,
  formatDayDate,
  localInstant,
  nextReminder,
  noteType,
  remindersPath,
  showMax,
  type Widget,
  defaultDashboard,
} from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { TooltipProvider } from "@/components/ui/tooltip";
import { browserTimeZone, failedBecause } from "../../api/client";
import { createQueryClient } from "../../api/query-client";
import { fakeEntitiesApi, testRecord } from "../../entities/fake-api";
import { answerEmpty } from "../../notifications/fake-api";
import { reminderIcon } from "../../notifications/look";
import { testId } from "../../option-lists/fake-api";
import { UndoProvider } from "../../undo/undo";
import { drawWidgetsWide, soleCard } from "../fake-api";
import { widgetKinds } from "../kinds";
import { WidgetFrame } from "../WidgetFrame";
import reminders from "./reminders";

const words = copy.dashboard.kinds.reminders;
const due = copy.app.notifications.followUpDue;
const notes = copy.records.notes;
const hourMs = 3_600_000;
const now = new Date(2026, 10, 27, 12);
const at = (hours: number) => new Date(now.getTime() + hours * hourMs).toISOString();
const midnight = (days: number) => new Date(2026, 10, 27 + days).toISOString();

const note = (n: number, title: string, values: EntityRecord["values"] = {}) => testRecord(n, { ...emptyEntityValues(noteType), title, ...values });
const dated = (n: number, title: string, when: string, timed = true, { repeat = "never", ...values }: EntityRecord["values"] = {}) =>
  note(n, title, { reminder: { at: when, timed, repeat, days: [], anchor: null }, ...values });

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

const widget = (n: number, options: Record<string, unknown> = {}): Widget => ({ id: testId(n), kind: reminders.slug, width: 1, home: "main", stack: 0, options });

type Answer = (url: string, init?: RequestInit) => Response | Promise<Response> | undefined;

function renderWidgets(records: EntityRecord[], widgets: Widget[], answer?: Answer, write?: Answer) {
  api = fakeEntitiesApi({ records: { notes: records }, fallback: answerEmpty, dashboard: { ...defaultDashboard, widgets } });
  const fetch = vi.fn(
    async (url: string, init?: RequestInit) =>
      (url.startsWith(`${remindersPath}?`) ? answer?.(url) : init?.method === "PATCH" && url.startsWith("/api/entities/notes/") ? write?.(url, init) : undefined) ?? api.fetch(url, init),
  );
  vi.stubGlobal("fetch", fetch);
  const component = () => (
    <>
      {widgets.map((one) => (
        <WidgetFrame menu={soleCard} key={one.id} shown={{ widget: one, kind: reminders, title: words.title }} />
      ))}
    </>
  );
  const router = createRouter({ routeTree: createRootRoute({ component }), history: createMemoryHistory() });
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <TooltipProvider>
          <RouterProvider router={router} />
        </TooltipProvider>
      </UndoProvider>
    </QueryClientProvider>,
  );
  return () => fetch.mock.calls.filter(([url]) => url.startsWith(`${remindersPath}?`)).length;
}

const region = () => screen.findByRole("region", { name: words.title });
const rowTitles = (box: HTMLElement) =>
  within(box)
    .queryAllByText((_, element) => element?.getAttribute("data-slot") === "linked-row-title")
    .map((title) => title.textContent);
const doneButton = (box: HTMLElement, title: string) => within(box).getByRole("button", { name: words.done.label(title) });
const pushButton = (box: HTMLElement, title: string) => within(box).getByRole("button", { name: words.push.label(title) });
const dayMenu = (title: string) => screen.findByRole("dialog", { name: words.push.label(title) });
const noteWrites = () => api.writes.filter((one) => one.url.startsWith("/api/entities/notes/"));
const held = () => new Promise<Response>(() => {});

function dropFocusOnMove() {
  const insertBefore = Node.prototype.insertBefore;
  const appendChild = Node.prototype.appendChild;
  const blurIfMoved = (node: Node) => {
    const active = document.activeElement;
    if (node.isConnected && active instanceof HTMLElement && node.contains(active)) return () => active.blur();
    return () => {};
  };
  vi.spyOn(Node.prototype, "insertBefore").mockImplementation(function <T extends Node>(this: Node, node: T, child: Node | null): T {
    const blur = blurIfMoved(node);
    const moved = insertBefore.call(this, node, child) as T;
    blur();
    return moved;
  });
  vi.spyOn(Node.prototype, "appendChild").mockImplementation(function <T extends Node>(this: Node, node: T): T {
    const blur = blurIfMoved(node);
    const moved = appendChild.call(this, node) as T;
    blur();
    return moved;
  });
}

const three = () => [dated(1, "Update CV", at(-50)), dated(2, "Pay rent", at(-26)), dated(3, "Send thank-you notes", midnight(0), false)];

test("Reminders is a known kind from its file alone, placed once, with the inbox's bell", () => {
  expect(widgetKinds).toContain(reminders);
  expect(reminders.several).toBe(false);
  expect(reminders.width).toBe(1);
  expect(reminders.icon).toBe(reminderIcon);
  expect(reminders.words).toBe(copy.dashboard.kinds.reminders);
});

test("it lists the open Reminders, the due ones oldest first in the overdue and due tones, then the ones ahead soonest first in plain day words", async () => {
  renderWidgets(
    [
      ...three(),
      dated(4, "Weekly review", midnight(-1), false, { repeat: "weekly" }),
      dated(5, "Practice system design", localInstant("2026-12-04", 9, 0).toISOString()),
      dated(6, "Renew the domain", midnight(2), false),
      dated(7, "Book a mock interview", midnight(-2), false, { state: "done" }),
      note(8, "Salary research"),
    ],
    [widget(1, { show: 10 })],
  );
  const box = await region();

  await waitFor(() => expect(rowTitles(box)).toEqual(["Update CV", "Weekly review", "Pay rent", "Send thank-you notes", "Renew the domain", "Practice system design"]));
  const links = within(box)
    .getAllByRole("link")
    .filter((link) => link.closest("li"));
  expect(links.map((link) => link.getAttribute("href"))).toEqual([1, 4, 2, 3, 6, 5].map((n) => `/notes/${testId(n)}`));
  const whens = links.map((link) => link.querySelector("[data-tone]") as HTMLElement);
  expect(whens.map((when) => when.getAttribute("data-tone"))).toEqual(["overdue", "overdue", "overdue", "due", "ahead", "ahead"]);
  expect(whens.slice(0, 4).map((when) => when.textContent)).toEqual([due.overdue(2), due.overdue(1), due.overdue(1), due.dueToday]);
  expect(whens[4]?.textContent).toBe(new Date(midnight(2)).toLocaleDateString(undefined, { weekday: "long" }));
  expect(whens[5]?.textContent).toBe(new Date(localInstant("2026-12-04", 9, 0)).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }));
  expect(within(links[1] as HTMLElement).getByText(notes.rule.every(1, notes.rule.units.weekly), { exact: false })).toBeDefined();
  expect(links[0]?.textContent).not.toContain(notes.rule.every(1, notes.rule.units.weekly));
  expect(box.textContent).not.toContain(copy.dashboard.more(6, 6));
});

test("a timed Reminder due earlier today says its time", async () => {
  renderWidgets([dated(1, "Update CV", at(-2))], [widget(1)]);
  const box = await region();

  const row = await within(box).findByRole("link", { name: /Update CV/ });
  expect(row.textContent).toContain(due.dueTodayAt(new Date(at(-2)).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })));
});

test("Show 5, 10 and 20 each draw from the one cut answer, and the count line reads the server's total", async () => {
  const rows = Array.from({ length: showMax }, (_, i) => ({ id: testId(i + 1), title: `Reminder ${i + 1}`, at: at(-(showMax - i)), timed: true, repeat: "never", days: [], anchor: null }));
  const total = showMax + 9;
  const reads = renderWidgets([], [widget(1), widget(2, { show: 10 }), widget(3, { show: 20 })], () => Response.json({ reminders: rows, total }));
  const [five, ten, twenty] = (await screen.findAllByRole("region", { name: words.title })) as [HTMLElement, HTMLElement, HTMLElement];

  await waitFor(() => expect(within(twenty).getAllByRole("listitem")).toHaveLength(showMax));
  expect(rowTitles(five)).toEqual(rows.slice(0, 5).map((one) => one.title));
  expect(rowTitles(ten)).toHaveLength(10);
  expect(within(five).getByText(copy.dashboard.more(5, total))).toBeDefined();
  expect(within(twenty).getByText(copy.dashboard.more(showMax, total))).toBeDefined();
  expect(reads()).toBe(1);
});

test("Open leads to the Notes page with Reminders chosen", async () => {
  renderWidgets([dated(1, "Call back", at(-1))], [widget(1)]);
  const open = await screen.findByRole("link", { name: words.open(words.title) });
  expect(open.getAttribute("href")).toBe("/notes?show=reminders");
});

test("with no open Reminder it says how they get here, and New Reminder starts on today", async () => {
  renderWidgets([note(1, "Salary research"), dated(2, "Book a mock interview", midnight(-2), false, { state: "done" })], [widget(1)]);
  const box = await region();

  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(within(box).getByText(words.empty.description)).toBeDefined();
  const add = within(box).getByRole("link", { name: words.add });
  expect(add.getAttribute("href")).toBe(`/notes/new?reminder=${dayOf(now)}`);
});

test("a Reminder ahead turns due when its time comes, with no reload", async () => {
  vi.useRealTimers();
  vi.useFakeTimers({ now, toFake: ["Date", "setInterval", "clearInterval"], shouldAdvanceTime: true });
  renderWidgets([dated(1, "Update CV", at(0.5))], [widget(1)]);
  const box = await region();
  const when = async () => (await within(box).findByRole("link", { name: /Update CV/ })).querySelector("[data-tone]")?.getAttribute("data-tone");
  expect(await when()).toBe("ahead");

  await act(() => vi.advanceTimersByTimeAsync(0.5 * hourMs + 60_000));

  await waitFor(async () => expect(await when()).toBe("due"));
});

test("each row has Done and Push after its link, so Tab reaches the link and then each button", async () => {
  renderWidgets([dated(1, "Update CV", at(-5))], [widget(1)]);
  const box = await region();
  await within(box).findByText("Update CV");

  const row = within(box)
    .getByRole("link", { name: /Update CV/ })
    .closest("li") as HTMLElement;
  expect([...row.querySelectorAll("a, button, [tabindex]")]).toEqual([within(row).getByRole("link"), doneButton(box, "Update CV"), pushButton(box, "Update CV")]);
});

test("Done on a one-time Reminder takes the row out on press, before the write answers, and the count drops at once", async () => {
  const many = Array.from({ length: 7 }, (_, i) => dated(i + 1, `Reminder ${i + 1}`, at(-(10 - i))));
  const sent: unknown[] = [];
  renderWidgets(many, [widget(1)], undefined, (url, init) => {
    sent.push([url, JSON.parse(String(init?.body))]);
    return held();
  });
  const box = await region();
  await within(box).findByText(copy.dashboard.more(5, 7));

  const done = doneButton(box, "Reminder 1");
  fireEvent.click(done);
  fireEvent.click(done);

  await waitFor(() => expect(rowTitles(box)).toEqual(["Reminder 2", "Reminder 3", "Reminder 4", "Reminder 5", "Reminder 6"]));
  expect(within(box).getByText(copy.dashboard.more(5, 6))).toBeDefined();
  expect(sent).toEqual([[`/api/entities/notes/${testId(1)}`, { state: "done" }]]);
});

test("Done writes Done and its toast offers Undo, which undoes that change", async () => {
  renderWidgets(three(), [widget(1)]);
  const box = await region();
  await within(box).findByText("Pay rent");

  fireEvent.click(doneButton(box, "Pay rent"));

  await waitFor(() => expect(rowTitles(box)).toEqual(["Update CV", "Send thank-you notes"]));
  expect(noteWrites()).toEqual([{ method: "PATCH", url: `/api/entities/notes/${testId(2)}`, body: { state: "done" } }]);
  const toast = (await screen.findByText(changeToast({ kind: "done", thing: copy.terms.reminder }) as string)).closest("li") as HTMLElement;
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/changes\/.+\/undo$/), expect.objectContaining({ method: "POST" })));
});

test("Done on a repeating Reminder moves it to its next date, and the row moves to its new place with focus on its Done", async () => {
  const weekly = dated(1, "Weekly review", midnight(-1), false, { repeat: "weekly" });
  renderWidgets([weekly, dated(2, "Update CV", at(-1)), dated(3, "Renew the domain", midnight(2), false)], [widget(1)]);
  const box = await region();
  await within(box).findByText("Weekly review");
  dropFocusOnMove();

  doneButton(box, "Weekly review").focus();
  fireEvent.click(doneButton(box, "Weekly review"));

  await waitFor(() => expect(rowTitles(box)).toEqual(["Update CV", "Renew the domain", "Weekly review"]));
  const next = nextReminder({ at: midnight(-1), timed: false, repeat: "weekly", days: [], anchor: null }, dayOf(now), browserTimeZone(), "monday");
  expect(noteWrites()).toEqual([{ method: "PATCH", url: `/api/entities/notes/${testId(1)}`, body: { reminder: next, state: "open" } }]);
  expect(await screen.findByText(changeToast({ kind: "done", thing: copy.terms.reminder }) as string)).toBeDefined();
  expect(document.activeElement).toBe(doneButton(box, "Weekly review"));
});

test("Push opens the day menu, and a day moves the Reminder there in one write, keeping its time; the row moves to its place with focus on Push, and its toast offers Undo", async () => {
  renderWidgets([dated(1, "Update CV", localInstant("2026-11-26", 15, 45).toISOString()), dated(2, "Pay rent", at(-2)), dated(3, "Renew the domain", midnight(4), false)], [widget(1)]);
  const box = await region();
  await within(box).findByText("Pay rent");
  dropFocusOnMove();

  pushButton(box, "Update CV").focus();
  fireEvent.click(pushButton(box, "Update CV"));
  const menu = await dayMenu("Update CV");
  fireEvent.click(within(menu).getByRole("option", { name: new RegExp(`^${copy.dashboard.days.tomorrow}`) }));

  await waitFor(() => expect(rowTitles(box)).toEqual(["Pay rent", "Update CV", "Renew the domain"]));
  await waitFor(() => expect(document.activeElement).toBe(pushButton(box, "Update CV")));
  expect(noteWrites()).toEqual([
    { method: "PATCH", url: `/api/entities/notes/${testId(1)}`, body: { reminder: { at: localInstant("2026-11-28", 15, 45).toISOString(), timed: true, repeat: "never", days: [], anchor: null } } },
  ]);
  const toast = (await screen.findByText(changeToast({ kind: "pushed", thing: copy.terms.reminder }) as string)).closest("li") as HTMLElement;
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/changes\/.+\/undo$/), expect.objectContaining({ method: "POST" })));
});

test("Push on a Reminder ahead offers only days after its own, so it never lands sooner", async () => {
  const sunday = localInstant("2026-12-06", 9, 3).toISOString();
  renderWidgets([dated(1, "Practice system design", sunday)], [widget(1)]);
  const box = await region();
  await within(box).findByText("Practice system design");

  fireEvent.click(pushButton(box, "Practice system design"));
  const menu = await dayMenu("Practice system design");
  const days = copy.dashboard.days;
  expect(
    within(menu)
      .getAllByRole("option")
      .map((option) => option.textContent),
  ).toEqual([
    `${days.dayLater}${formatDayDate(localInstant("2026-12-07").toISOString())}`,
    `${days.daysLater(3)}${formatDayDate(localInstant("2026-12-09").toISOString())}`,
    `${days.weekLater}${formatDayDate(localInstant("2026-12-13").toISOString())}`,
    days.chooseDay,
  ]);
  fireEvent.click(within(menu).getByRole("option", { name: days.chooseDay }));
  expect((within(menu).getByLabelText(days.day) as HTMLInputElement).value).toBe("2026-12-07");
  fireEvent.click(within(menu).getByRole("button", { name: words.push.submit }));

  await waitFor(() =>
    expect(noteWrites()).toEqual([
      { method: "PATCH", url: `/api/entities/notes/${testId(1)}`, body: { reminder: { at: localInstant("2026-12-07", 9, 3).toISOString(), timed: true, repeat: "never", days: [], anchor: null } } },
    ]),
  );
});

test("Choose Day takes the day entered, and a day already come keeps the row", async () => {
  renderWidgets([dated(1, "Update CV", midnight(-3), false)], [widget(1)]);
  const box = await region();
  await within(box).findByText("Update CV");

  fireEvent.click(pushButton(box, "Update CV"));
  const menu = await dayMenu("Update CV");
  fireEvent.click(within(menu).getByRole("option", { name: copy.dashboard.days.chooseDay }));
  fireEvent.change(within(menu).getByLabelText(copy.dashboard.days.day), { target: { value: "2026-11-26" } });
  fireEvent.click(within(menu).getByRole("button", { name: words.push.submit }));

  await waitFor(() => expect(noteWrites()).toHaveLength(1));
  expect(noteWrites()[0]?.body).toEqual({ reminder: { at: localInstant("2026-11-26").toISOString(), timed: false, repeat: "never", days: [], anchor: null } });
  await waitFor(() => expect(within(box).getByText(due.overdue(1))).toBeDefined());
  expect(rowTitles(box)).toEqual(["Update CV"]);
});

test("focus on a leaving row's Done moves to Done on the next row, else the previous, else the Widget body", async () => {
  renderWidgets(three(), [widget(1)]);
  const box = await region();
  await within(box).findByText("Send thank-you notes");

  doneButton(box, "Pay rent").focus();
  fireEvent.click(doneButton(box, "Pay rent"));
  await waitFor(() => expect(document.activeElement).toBe(doneButton(box, "Send thank-you notes")));

  fireEvent.click(doneButton(box, "Send thank-you notes"));
  await waitFor(() => expect(document.activeElement).toBe(doneButton(box, "Update CV")));

  fireEvent.click(doneButton(box, "Update CV"));
  expect(await within(box).findByText(words.empty.title)).toBeDefined();
  expect(document.activeElement).toBe(box.querySelector("[data-slot=widget-body]"));
});

test("after Undo brings a row back with focus on its Done, the toasts closing move focus nowhere and an open menu stays open", async () => {
  vi.useFakeTimers({ now, toFake: ["Date", "setTimeout", "clearTimeout"], shouldAdvanceTime: true });
  let undone = false;
  renderWidgets(three(), [widget(1)], (url) => (undone ? new Promise<void>((settle) => setTimeout(settle, 300)).then(() => api.fetch(url)) : undefined));
  const served = globalThis.fetch;
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      if (!/^\/api\/changes\/.+\/undo$/.test(url)) return served(url, init);
      undone = true;
      api.records.notes = (api.records.notes ?? []).map((record) => (record.id === testId(2) ? { ...record, values: { ...record.values, state: "open" } } : record));
      return Response.json({ undone: { id: "change-1", label: changeToast({ kind: "done", thing: copy.terms.reminder }) as string } });
    }),
  );
  const box = await region();
  await within(box).findByText("Send thank-you notes");

  act(() => doneButton(box, "Pay rent").focus());
  fireEvent.click(doneButton(box, "Pay rent"));
  await waitFor(() => expect(document.activeElement).toBe(doneButton(box, "Send thank-you notes")));
  const toast = (await screen.findByText(changeToast({ kind: "done", thing: copy.terms.reminder }) as string)).closest("li") as HTMLElement;
  const undo = within(toast).getByRole("button", { name: copy.common.undo });
  act(() => undo.focus());
  fireEvent.click(undo);

  await waitFor(() => expect(rowTitles(box)).toEqual(["Update CV", "Pay rent", "Send thank-you notes"]));
  await waitFor(() => expect(document.activeElement).toBe(doneButton(box, "Pay rent")));
  fireEvent.click(pushButton(box, "Update CV"));
  const menu = await dayMenu("Update CV");
  await act(() => vi.advanceTimersByTimeAsync(4000));

  expect(screen.queryByText(copy.changes.undo.undone)).toBeNull();
  expect(menu.isConnected).toBe(true);
  fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
  await waitFor(() => expect(menu.isConnected).toBe(false));
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(document.activeElement).toBe(pushButton(box, "Update CV"));
});

test("a failed Done puts the row back where it was, with focus back on its Done, and says what failed once", async () => {
  renderWidgets(three(), [widget(1)], undefined, () => Response.json({ message: copy.common.unexpectedError }, { status: 500 }));
  const box = await region();
  await within(box).findByText("Send thank-you notes");

  doneButton(box, "Pay rent").focus();
  fireEvent.click(doneButton(box, "Pay rent"));

  expect(await screen.findByText(failedBecause(words.done.error, copy.common.unexpectedError))).toBeDefined();
  await waitFor(() => expect(rowTitles(box)).toEqual(["Update CV", "Pay rent", "Send thank-you notes"]));
  expect(document.activeElement).toBe(doneButton(box, "Pay rent"));
  expect(screen.getAllByText(failedBecause(words.done.error, copy.common.unexpectedError))).toHaveLength(1);
});

test("a failed Push keeps the row where it was and says what failed", async () => {
  renderWidgets(three(), [widget(1)], undefined, () => Response.json({ message: copy.common.unexpectedError }, { status: 500 }));
  const box = await region();
  await within(box).findByText("Send thank-you notes");

  fireEvent.click(pushButton(box, "Update CV"));
  fireEvent.click(within(await dayMenu("Update CV")).getByRole("option", { name: new RegExp(`^${copy.dashboard.days.tomorrow}`) }));

  expect(await screen.findByText(failedBecause(words.push.error, copy.common.unexpectedError))).toBeDefined();
  expect(rowTitles(box)).toEqual(["Update CV", "Pay rent", "Send thank-you notes"]);
});
