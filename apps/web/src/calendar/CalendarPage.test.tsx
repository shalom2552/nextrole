import {
  applicationType,
  blockValues,
  contactType,
  copy,
  emptyEntityValues,
  type EntityRecord,
  formatDayRange,
  optionLists,
  organizationType,
  overdueMax,
  settingDefaults,
  taskType,
  wallInstant,
} from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserTimeZone } from "../api/client";
import { api, hold, openAddress, resetPage, serve } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";

const zone = browserTimeZone();
const at = (day: string, hour: number, minute = 0) => wallInstant(day, hour * 60 + minute, zone);
const outreach = testRecord(80, { name: "Outreach", color: testPalette[2]?.id ?? null, ...blockValues({ start: at("2026-12-07", 9), end: at("2026-12-07", 10) }) });
const prep = testRecord(81, { name: "Interview Prep", color: null, ...blockValues({ start: at("2026-12-09", 13), end: at("2026-12-09", 14) }) });
const nextWeek = testRecord(82, { name: "Side Project", color: null, ...blockValues({ start: at("2026-12-15", 10), end: at("2026-12-15", 11) }) });
const northpeak = testRecord(60, { ...emptyEntityValues(organizationType), name: "Northpeak" });
const application = testRecord(61, { ...emptyEntityValues(applicationType), organization: northpeak.id, followUp: { at: at("2026-12-08", 0), timed: false, note: null } });

let settings: Record<string, unknown>;

function setup(records: Record<string, EntityRecord[]> = {}) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  settings = Object.assign(lists.settings, settingDefaults);
  serve({
    records: { organizations: [northpeak], applications: [application], blocks: [outreach, prep, nextWeek], ...records },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 9, 12));
  localStorage.clear();
  setup();
});

afterEach(() => {
  vi.useRealTimers();
  localStorage.clear();
  resetPage();
});

const datedReads = () => api.fetch.mock.calls.filter(([url]) => url.startsWith("/api/dated?")).map(([url]) => Object.fromEntries(new URLSearchParams(url.slice("/api/dated?".length))));
const dayGroup = (name: string) => screen.getByRole("group", { name });
const allDayGroup = (name: string) => screen.getByRole("group", { name: copy.calendar.allDayOf(name) });
const blockName = (title: string) => new RegExp(`^${title}, ${copy.terms.block.title.one}, `);
const followUpName = new RegExp(`Northpeak.*, ${copy.terms.followUp.title.one}, ${copy.calendar.allDay}$`);
const address = () => `${window.location.pathname}${window.location.search}`;

async function openCalendar(path = "/calendar") {
  await openAddress(path);
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.calendar });
}

test("the week opens on today's week, reads it in the browser's zone, then the weeks around it, and puts each item in its day", async () => {
  await openCalendar();

  expect(await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") })).toBeDefined();
  const monday = dayGroup("Monday, December 7");
  expect(await within(monday).findByRole("button", { name: blockName("Outreach") })).toBeDefined();
  expect(within(dayGroup(copy.calendar.todayName("Wednesday, December 9"))).getByRole("button", { name: blockName("Interview Prep") })).toBeDefined();
  expect(within(allDayGroup("Tuesday, December 8")).getByRole("button", { name: followUpName })).toBeDefined();
  expect(screen.queryByRole("button", { name: blockName("Side Project") })).toBeNull();
  await waitFor(() => expect(datedReads()).toHaveLength(3));
  expect(datedReads()).toEqual([
    { from: "2026-12-07", to: "2026-12-13", timeZone: zone },
    { from: "2026-11-30", to: "2026-12-06", timeZone: zone },
    { from: "2026-12-14", to: "2026-12-20", timeZone: zone },
  ]);
});

test("a Block from the night before the week shows its part after midnight on the first day", async () => {
  const night = testRecord(83, { name: "Night Shift", color: null, ...blockValues({ start: at("2026-12-06", 22), end: at("2026-12-07", 1, 30) }) });
  setup({ blocks: [night] });
  await openCalendar();

  const piece = await within(dayGroup("Monday, December 7")).findByRole("button", { name: blockName("Night Shift") });
  expect(piece.dataset.continues).toBe("");
  expect(piece.dataset.ends).toBe("");
});

test("Delete and Backspace on an item that is not a Block are left to the browser", async () => {
  await openCalendar();
  const chip = await within(allDayGroup("Tuesday, December 8")).findByRole("button", { name: followUpName });

  expect(fireEvent.keyDown(chip, { key: "Delete" })).toBe(true);
  expect(fireEvent.keyDown(chip, { key: "Backspace" })).toBe(true);
  expect(api.writes).toEqual([]);
});

test("a Sunday week start shows Sunday to Saturday", async () => {
  setup();
  settings.weekStart = "sunday";
  await openCalendar();

  expect(await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 6") })).toBeDefined();
  expect(dayGroup("Sunday, December 6")).toBeDefined();
  await waitFor(() => expect(datedReads()[0]).toEqual({ from: "2026-12-06", to: "2026-12-12", timeZone: zone }));
});

test("Next Week, Previous Week and Today move the week through the address, and weeks read ahead or visited are not read again", async () => {
  await openCalendar();
  await screen.findByRole("button", { name: blockName("Outreach") });

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextWeek }));
  await waitFor(() => expect(address()).toBe("/calendar?day=2026-12-16"));
  expect(await screen.findByRole("button", { name: blockName("Side Project") })).toBeDefined();
  expect(screen.queryByRole("button", { name: blockName("Outreach") })).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.previousWeek }));
  await waitFor(() => expect(address()).toBe("/calendar?day=2026-12-09"));
  expect(await screen.findByRole("button", { name: blockName("Outreach") })).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.previousWeek }));
  await waitFor(() => expect(address()).toBe("/calendar?day=2026-12-02"));
  fireEvent.click(screen.getByRole("button", { name: copy.common.when.today }));
  await waitFor(() => expect(address()).toBe("/calendar"));
  expect(await screen.findByRole("button", { name: blockName("Outreach") })).toBeDefined();

  await waitFor(() => expect(datedReads().map((range) => range.from)).toEqual(["2026-12-07", "2026-11-30", "2026-12-14", "2026-12-21", "2026-11-23"]));
});

test("the weeks beside show the items read ahead, hidden and inert, with no read of their own", async () => {
  await openCalendar();
  await screen.findByRole("button", { name: blockName("Outreach") });
  await waitFor(() => expect(datedReads()).toHaveLength(3));

  const ahead = await screen.findByRole("button", { name: blockName("Side Project"), hidden: true });
  expect(ahead.closest("[inert]")).not.toBeNull();
  expect(screen.queryByRole("button", { name: blockName("Side Project") })).toBeNull();
  expect(datedReads()).toHaveLength(3);
});

test("a week beside whose read a write cut off reads itself again once the write is saved", async () => {
  const later = testRecord(84, { name: "Later Week", color: null, ...blockValues({ start: at("2026-12-22", 10), end: at("2026-12-22", 11) }) });
  setup({ blocks: [outreach, prep, nextWeek, later] });
  const held = hold();
  const rest = globalThis.fetch;
  let asked = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/dated?") && url.includes("from=2026-12-21") && !asked) {
      asked = true;
      await held.promise;
    }
    return rest(url, init);
  });
  await openCalendar();
  await screen.findByRole("button", { name: blockName("Outreach") });

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextWeek }));
  const side = await screen.findByRole("button", { name: blockName("Side Project") });
  await waitFor(() => expect(asked).toBe(true));
  side.focus();
  fireEvent.keyDown(side, { key: "Delete" });
  await waitFor(() => expect(api.writes.length).toBeGreaterThan(0));
  await act(async () => held.release());

  expect(await screen.findByRole("button", { name: blockName("Later Week"), hidden: true })).toBeDefined();
});

test("on a phone the page title is the week's dates, the year only when not this year, and the tab still says Calendar", async () => {
  const width = window.innerWidth;
  window.innerWidth = 360;
  try {
    await openAddress("/calendar");
    await screen.findByRole("heading", { level: 1, name: formatDayRange("2026-12-07", "2026-12-13", false) });
    expect(document.title).toBe(copy.app.tabTitle([copy.app.nav.calendar]));
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();

    await openAddress("/calendar?day=2026-12-30");
    await screen.findByRole("heading", { level: 1, name: formatDayRange("2026-12-28", "2027-01-03", true) });
  } finally {
    window.innerWidth = width;
  }
});

test("a day in the address opens its week", async () => {
  await openCalendar("/calendar?day=2026-12-17");

  expect(await screen.findByRole("button", { name: blockName("Side Project") })).toBeDefined();
  expect(screen.getByRole("region", { name: copy.calendar.weekOf("Dec 14") })).toBeDefined();
});

test("hiding a group in Show takes its items off without a new read, and stays hidden on this device", async () => {
  await openCalendar();
  await screen.findByRole("button", { name: blockName("Outreach") });
  await waitFor(() => expect(datedReads()).toHaveLength(3));
  const read = datedReads();

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
  fireEvent.click(await screen.findByRole("checkbox", { name: copy.terms.block.title.many }));

  await waitFor(() => expect(screen.queryByRole("button", { name: blockName("Outreach") })).toBeNull());
  expect(screen.getByRole("button", { name: followUpName })).toBeDefined();
  expect(datedReads()).toEqual(read);

  cleanup();
  await openCalendar();
  expect(await screen.findByRole("button", { name: followUpName })).toBeDefined();
  expect(screen.queryByRole("button", { name: blockName("Outreach") })).toBeNull();
  expect(screen.getByRole("button", { name: copy.calendar.showHidden(1) })).toBeDefined();
});

test("while the week loads the grid is drawn and says it is loading, and the items come into it", async () => {
  const held = hold();
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/dated?")) await held.promise;
    return rest(url, init);
  });
  await openCalendar();

  const region = await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });
  expect(region.getAttribute("aria-busy")).toBe("true");
  expect(within(region).getByRole("status").textContent).toBe(copy.common.loadingLabel);
  expect(region.querySelectorAll("[data-slot=skeleton]")).toHaveLength(14);
  expect(dayGroup("Monday, December 7")).toBeDefined();
  expect(screen.queryByRole("button", { name: blockName("Outreach") })).toBeNull();

  await act(async () => held.release());
  expect(await screen.findByRole("button", { name: blockName("Outreach") })).toBeDefined();
  expect(region.getAttribute("aria-busy")).toBe("false");
  expect(within(region).queryByRole("status")).toBeNull();
  expect(region.querySelectorAll("[data-slot=skeleton]")).toHaveLength(0);
});

test("a week that can't be read says so with Retry, and Retry reads it again", async () => {
  const rest = globalThis.fetch;
  let refuse = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/dated?") && refuse) return Response.json({ message: "Nope." }, { status: 400 });
    return rest(url, init);
  });
  await openCalendar();

  const alert = await screen.findByRole("alert");
  expect(within(alert).getByText(copy.calendar.loadError)).toBeDefined();
  refuse = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await screen.findByRole("button", { name: blockName("Outreach") })).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a Follow-Up opens its record, and Back returns to the same week with focus on the Follow-Up", async () => {
  await openCalendar("/calendar?day=2026-12-08");

  fireEvent.click(await screen.findByRole("button", { name: followUpName }));
  await waitFor(() => expect(address()).toBe(`/applications/${application.id}`));

  act(() => window.history.back());
  await waitFor(() => expect(address()).toBe("/calendar?day=2026-12-08"));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: followUpName })));
});

test("a Block chooses itself in the address, stays on its week and opens its panel, and Back closes it", async () => {
  await openCalendar();

  fireEvent.click(await screen.findByRole("button", { name: blockName("Outreach") }));
  await waitFor(() => expect(address()).toBe(`/calendar?block=${outreach.id}`));
  expect(await screen.findByRole("dialog", { name: "Outreach" })).toBeDefined();
  expect(screen.getByRole("button", { name: blockName("Outreach"), hidden: true }).dataset.selected).toBe("true");

  act(() => window.history.back());
  await waitFor(() => expect(address()).toBe("/calendar"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
});

test("a busy day keeps every item, with overlapping ones side by side", async () => {
  const busy = Array.from({ length: 12 }, (_, index) =>
    testRecord(200 + index, { name: `Busy ${index}`, color: null, ...blockValues({ start: at("2026-12-10", 9, index * 10), end: at("2026-12-10", 11) }) }),
  );
  setup({ blocks: busy });
  await openCalendar();

  const thursday = dayGroup("Thursday, December 10");
  await waitFor(() => expect(within(thursday).getAllByRole("button")).toHaveLength(12));
  const lanes = within(thursday)
    .getAllByRole("button")
    .map((button) => button.style.getPropertyValue("--item-lane"));
  expect(new Set(lanes).size).toBe(12);
});

test("more than three all-day items fold behind Show All, which shows the rest", async () => {
  const followUps = ["Alpha", "Bravo", "Charlie", "Delta", "Echo"].map((name, index) =>
    testRecord(300 + index, { ...emptyEntityValues(contactType), name, followUp: { at: at("2026-12-11", 0), timed: false, note: null } }),
  );
  setup({ contacts: followUps });
  await openCalendar();

  const friday = () => allDayGroup("Friday, December 11");
  await waitFor(() => expect(within(friday()).getAllByRole("button")).toHaveLength(3));
  expect(within(friday()).getByText(copy.calendar.more(2))).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.showAll }));
  expect(within(friday()).getAllByRole("button")).toHaveLength(5);
  expect(screen.getByRole("button", { name: copy.calendar.showLess }).getAttribute("aria-expanded")).toBe("true");
});

const taskDay = (day: string, hour?: number) => ({ at: hour === undefined ? `${day}T00:00:00.000Z` : at(day, hour), timed: hour !== undefined, repeat: "never", days: [], anchor: null });
const taskRecord = (n: number, title: string, day: object | null, state = "open") => testRecord(n, { ...emptyEntityValues(taskType), title, day, state });
const taskName = (title: string) => new RegExp(`^${title}, ${copy.terms.task.title.one}, `);
const tick = (title: string) => screen.getByRole("checkbox", { name: copy.records.tasks.tick.label(title) });
const todayName = copy.calendar.todayName("Wednesday, December 9");
const today = () => allDayGroup(todayName);
const dayTasks = (name: string) => screen.findByRole("dialog", { name: copy.calendar.tasksOn(name) });
const rowTitles = (surface: HTMLElement) =>
  within(surface)
    .getAllByRole("link")
    .map((link) => link.querySelector("[data-slot=linked-row-title]")?.textContent);
const someTasks = () => [
  taskRecord(400, "Call back", taskDay("2026-12-09", 15)),
  taskRecord(401, "Renew", taskDay("2026-12-02")),
  taskRecord(402, "Late reply", taskDay("2026-12-08", 9)),
  taskRecord(403, "Filed", taskDay("2026-12-07"), "done"),
  taskRecord(404, "Tidy", taskDay("2026-12-09")),
  taskRecord(405, "Someday", null),
];

test("a day shows its Tasks as one chip counting the open ones; today counts open ones from before and is red; a day with only done ones looks done; a day with none has none", async () => {
  setup({ tasks: someTasks() });
  await openCalendar();

  const chip = await within(today()).findByRole("button", { name: copy.calendar.openTasks(4, 2) });
  expect(chip.dataset.tone).toBe("overdue");
  expect(within(allDayGroup("Monday, December 7")).getByRole("button", { name: copy.calendar.doneTasks(1) }).dataset.tone).toBe("done");
  expect(
    within(allDayGroup("Tuesday, December 8"))
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label")),
  ).toEqual([expect.stringMatching(followUpName)]);
  expect(within(allDayGroup("Thursday, December 10")).queryByRole("button")).toBeNull();
  for (const title of ["Call back", "Renew", "Late reply", "Filed", "Tidy", "Someday"]) expect(screen.queryByRole("button", { name: taskName(title) })).toBeNull();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.queryByRole("link", { name: new RegExp(copy.records.page.new(copy.terms.task)) })).toBeNull();
});

test("the chip opens the day's Tasks, overdue first with their day, then by time; a tick writes once and the count follows at once; a Task opens its page, and Back comes to the chip", async () => {
  setup({ tasks: someTasks() });
  const held = hold();
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") await held.promise;
    return rest(url, init);
  });
  await openCalendar();

  fireEvent.click(await within(today()).findByRole("button", { name: copy.calendar.openTasks(4, 2) }));
  const surface = await dayTasks(todayName);
  expect(rowTitles(surface)).toEqual(["Renew", "Late reply", "Tidy", "Call back"]);
  expect(within(surface).getByRole("link", { name: /^Renew/ }).textContent).toContain("Dec 2");
  expect(within(surface).getByRole("textbox", { name: copy.records.tasks.add })).toBeDefined();

  fireEvent.click(within(surface).getByRole("checkbox", { name: copy.records.tasks.tick.label("Tidy") }));
  expect(await within(today()).findByRole("button", { name: copy.calendar.openTasks(3, 2) })).toBeDefined();
  expect(tick("Tidy").getAttribute("aria-checked")).toBe("true");
  await act(async () => held.release());
  const patches = () => api.writes.filter((write) => write.method === "PATCH");
  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(404)}`, body: { state: "done" } }]));
  await waitFor(() => expect(tick("Tidy").getAttribute("aria-checked")).toBe("true"));
  expect(within(today()).getByRole("button", { name: copy.calendar.openTasks(3, 2) })).toBeDefined();
  expect(address()).toBe("/calendar");

  fireEvent.click(within(await dayTasks(todayName)).getByRole("link", { name: /^Call back/ }));
  await waitFor(() => expect(address()).toBe(`/tasks/${testId(400)}`));
  act(() => window.history.back());
  await waitFor(() => expect(address()).toBe("/calendar"));
  await waitFor(() => expect(document.activeElement).toBe(within(today()).getByRole("button", { name: copy.calendar.openTasks(3, 2) })));
});

test("a day's header opens its Tasks, where Add Task makes a Task on that day; Tasks hidden in Show take the chip and the header off", async () => {
  await openCalendar();
  await screen.findByRole("button", { name: blockName("Outreach") });

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.tasksOn("Thursday, December 10") }));
  const surface = await dayTasks("Thursday, December 10");
  expect(within(surface).queryByRole("link")).toBeNull();
  const box = within(surface).getByRole("textbox", { name: copy.records.tasks.add });
  fireEvent.change(box, { target: { value: "Plan the week" } });
  fireEvent.keyDown(box, { key: "Enter" });

  await waitFor(() => expect(api.writes.filter((write) => write.method === "POST")).toHaveLength(1));
  const [posted] = api.writes.filter((write) => write.method === "POST");
  expect(posted?.url).toBe("/api/entities/tasks");
  expect(posted?.body).toMatchObject({ title: "Plan the week", day: { at: "2026-12-10T00:00:00.000Z", timed: false, repeat: "never" } });
  expect(await within(allDayGroup("Thursday, December 10")).findByRole("button", { name: copy.calendar.openTasks(1, 0) })).toBeDefined();
  expect(rowTitles(await dayTasks("Thursday, December 10"))).toEqual(["Plan the week"]);

  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
  fireEvent.click(await screen.findByRole("checkbox", { name: copy.terms.task.title.many }));
  await waitFor(() => expect(within(allDayGroup("Thursday, December 10")).queryByRole("button")).toBeNull());
  expect(screen.queryByRole("button", { name: copy.calendar.tasksOn("Thursday, December 10") })).toBeNull();
});

test("open Tasks from before today past the first ten count on today's chip, and its list says how many more", async () => {
  setup({ tasks: Array.from({ length: overdueMax + 2 }, (_, n) => taskRecord(400 + n, `Old ${n}`, taskDay(`2026-11-${String(10 + n).padStart(2, "0")}`))) });
  await openCalendar();

  fireEvent.click(await within(today()).findByRole("button", { name: copy.calendar.openTasks(overdueMax + 2, overdueMax + 2) }));
  const surface = await dayTasks(todayName);
  expect(rowTitles(surface)).toHaveLength(overdueMax);
  expect(rowTitles(surface)[0]).toBe("Old 0");
  expect(within(surface).getByText(copy.calendar.more(2))).toBeDefined();
});
