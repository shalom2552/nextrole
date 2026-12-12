import {
  applicationType,
  blockValues,
  changeToast,
  contactType,
  copy,
  emptyEntityValues,
  type EntityRecord,
  formatDay,
  formatDayRange,
  noteType,
  optionLists,
  organizationType,
  overdueMax,
  settingDefaults,
  taskType,
  undatedPath,
  wallInstant,
} from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserTimeZone } from "../api/client";
import { api, hold, openAddress, resetPage, serve, toastOf, watchUndo } from "../entities/entity-pages-fixtures";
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
    { from: "2026-12-07", to: "2026-12-13", timeZone: zone, weekStart: "monday" },
    { from: "2026-11-30", to: "2026-12-06", timeZone: zone, weekStart: "monday" },
    { from: "2026-12-14", to: "2026-12-20", timeZone: zone, weekStart: "monday" },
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
  await waitFor(() => expect(datedReads()[0]).toEqual({ from: "2026-12-06", to: "2026-12-12", timeZone: zone, weekStart: "sunday" }));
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

test("on a phone the page title is the dates shown, the year only when not this year, and the tab still says Calendar", async () => {
  const width = window.innerWidth;
  window.innerWidth = 360;
  try {
    await openAddress("/calendar?view=week");
    await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });
    await screen.findByRole("heading", { level: 1, name: formatDayRange("2026-12-07", "2026-12-13", false) });
    expect(document.title).toBe(copy.app.tabTitle([copy.app.nav.calendar]));
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();

    await openAddress("/calendar?view=week&day=2026-12-30");
    await screen.findByRole("heading", { level: 1, name: formatDayRange("2026-12-28", "2027-01-03", true) });
    cleanup();

    await openAddress("/calendar?day=2026-12-30");
    await screen.findByRole("heading", { level: 1, name: formatDay("2026-12-30", { weekday: "short", month: "short", day: "numeric" }) });
    cleanup();
    await openAddress("/calendar?day=2027-01-02");
    await screen.findByRole("heading", { level: 1, name: formatDay("2027-01-02", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) });
  } finally {
    window.innerWidth = width;
  }
});

test("a day in the address opens its week", async () => {
  await openCalendar("/calendar?day=2026-12-17");

  expect(await screen.findByRole("button", { name: blockName("Side Project") })).toBeDefined();
  expect(screen.getByRole("region", { name: copy.calendar.weekOf("Dec 14") })).toBeDefined();
});

const dayTitle = (day: string) => formatDay(day, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const viewSwitch = () => screen.getByRole("radiogroup", { name: copy.calendar.view });

test("Day view draws the one day from the week's read, with no read of its own", async () => {
  await openCalendar("/calendar?view=day&day=2026-12-09");

  const region = await screen.findByRole("region", { name: todayName });
  expect(await within(region).findByRole("button", { name: blockName("Interview Prep") })).toBeDefined();
  expect(region.querySelectorAll("[data-step='0'] fieldset[data-day]")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: blockName("Outreach") })).toBeNull();
  expect(screen.queryByRole("button", { name: followUpName })).toBeNull();
  expect(screen.getByRole("heading", { level: 2, name: dayTitle("2026-12-09") })).toBeDefined();
  await waitFor(() => expect(datedReads()).toHaveLength(3));
  expect(datedReads()).toEqual([
    { from: "2026-12-07", to: "2026-12-13", timeZone: zone, weekStart: "monday" },
    { from: "2026-11-30", to: "2026-12-06", timeZone: zone, weekStart: "monday" },
    { from: "2026-12-14", to: "2026-12-20", timeZone: zone, weekStart: "monday" },
  ]);
});

test("Next Day and Previous Day step one day, across the week's edge, reading only the weeks not read yet", async () => {
  await openCalendar("/calendar?view=day&day=2026-12-13");
  await screen.findByRole("region", { name: "Sunday, December 13" });
  await waitFor(() => expect(datedReads()).toHaveLength(3));

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextDay }));
  await waitFor(() => expect(address()).toBe("/calendar?view=day&day=2026-12-14"));
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextDay }));
  await waitFor(() => expect(address()).toBe("/calendar?view=day&day=2026-12-15"));
  expect(await screen.findByRole("button", { name: blockName("Side Project") })).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.previousDay }));
  await waitFor(() => expect(address()).toBe("/calendar?view=day&day=2026-12-14"));
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.previousDay }));
  await waitFor(() => expect(address()).toBe("/calendar?view=day&day=2026-12-13"));
  expect(screen.getByRole("heading", { level: 2, name: dayTitle("2026-12-13") })).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: copy.common.when.today }));
  await waitFor(() => expect(address()).toBe("/calendar?view=day"));
  expect(await screen.findByRole("region", { name: todayName })).toBeDefined();
  expect(datedReads().map((range) => range.from)).toEqual(["2026-12-07", "2026-11-30", "2026-12-14", "2026-12-21"]);
});

test("the Day and Week switch sits in the bar, keeps the day, and the view stays in the address", async () => {
  await openCalendar("/calendar?day=2026-12-10");
  await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });
  expect(within(viewSwitch()).getByRole("radio", { name: copy.calendar.weekView }).getAttribute("aria-checked")).toBe("true");

  expect(document.querySelector("[data-view-switched]")).toBeNull();
  fireEvent.click(within(viewSwitch()).getByRole("radio", { name: copy.calendar.dayView }));
  await waitFor(() => expect(address()).toBe("/calendar?day=2026-12-10&view=day"));
  expect(await screen.findByRole("region", { name: "Thursday, December 10" })).toBeDefined();
  expect(document.querySelector("[data-view-switched]")?.getAttribute("data-view-switched")).toBe("day");

  fireEvent.click(within(viewSwitch()).getByRole("radio", { name: copy.calendar.weekView }));
  await waitFor(() => expect(address()).toBe("/calendar?day=2026-12-10&view=week"));
  expect(await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") })).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
  await screen.findByRole("checkbox", { name: copy.terms.block.title.many });
  expect(screen.getAllByRole("radiogroup", { hidden: true })).toHaveLength(1);
});

test("Default View opens the Calendar from a tablet up, the address wins over it, and a phone opens on Day", async () => {
  settings.calendarView = "day";
  await openCalendar();
  expect(await screen.findByRole("region", { name: todayName })).toBeDefined();
  cleanup();
  await openCalendar("/calendar?view=week");
  expect(await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") })).toBeDefined();
  cleanup();

  settings.calendarView = "week";
  await openCalendar();
  expect(await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") })).toBeDefined();
  cleanup();

  await onPhone(async () => {
    await openAddress("/calendar");
    expect(await screen.findByRole("region", { name: todayName })).toBeDefined();
    expect(screen.queryByRole("radiogroup")).toBeNull();
    cleanup();
    await openAddress("/calendar?view=week");
    expect(await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") })).toBeDefined();
  });
});

test("on a phone the view is chosen in Show", async () => {
  await onPhone(async () => {
    await openAddress("/calendar?day=2026-12-10");
    await screen.findByRole("region", { name: "Thursday, December 10" });

    fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
    const sheet = await screen.findByRole("dialog");
    expect(
      within(within(sheet).getByRole("radiogroup", { name: copy.calendar.view }))
        .getByRole("radio", { name: copy.calendar.dayView })
        .getAttribute("aria-checked"),
    ).toBe("true");
    fireEvent.click(within(sheet).getByRole("radio", { name: copy.calendar.weekView }));

    await waitFor(() => expect(address()).toBe("/calendar?day=2026-12-10&view=week"));
    expect(await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") })).toBeDefined();
  });
});

test("in Day view a Block from the night before shows its part after midnight", async () => {
  const night = testRecord(83, { name: "Night Shift", color: null, ...blockValues({ start: at("2026-12-08", 22), end: at("2026-12-09", 1, 30) }) });
  setup({ blocks: [night] });
  await openCalendar("/calendar?view=day&day=2026-12-09");

  const piece = await within(dayGroup(todayName)).findByRole("button", { name: blockName("Night Shift") });
  expect(piece.dataset.continues).toBe("");
});

test("in Day view a drag moves the Block", async () => {
  await openCalendar("/calendar?view=day&day=2026-12-09");
  const block = await screen.findByRole("button", { name: blockName("Interview Prep") });
  const grid = document.querySelector<HTMLElement>("[data-slot=calendar-grid]") as HTMLElement;
  vi.spyOn(grid, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 700, 2400));

  fireEvent.pointerDown(block, { pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, clientX: 10, clientY: 1310 });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: 10, clientY: 1510 });
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 1510 });

  await waitFor(() =>
    expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([
      { method: "PATCH", url: `/api/entities/blocks/${prep.id}`, body: blockValues({ start: at("2026-12-09", 15), end: at("2026-12-09", 16) }) },
    ]),
  );
});

test("a drag of a Block says it moved, with Undo, and Undo takes back that change by its id", async () => {
  await openCalendar("/calendar?view=day&day=2026-12-09");
  const block = await screen.findByRole("button", { name: blockName("Interview Prep") });
  const grid = document.querySelector<HTMLElement>("[data-slot=calendar-grid]") as HTMLElement;
  vi.spyOn(grid, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 700, 2400));
  const watched = watchUndo();

  fireEvent.pointerDown(block, { pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, clientX: 10, clientY: 1310 });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: 10, clientY: 1510 });
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 1510 });

  const toast = toastOf(await screen.findByText(changeToast({ kind: "moved", thing: copy.terms.block }) as string));
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(watched.undone).toEqual(watched.written));
  expect(watched.written).toHaveLength(1);
});

test("on a phone Day view shows one count button for all the day's all-day items, with no name chips, and it opens the day's sheet", async () => {
  setup({ tasks: [taskRecord(410, "Send the deck", taskDay("2026-12-11"))], contacts: fiveFollowUps() });
  await onPhone(async () => {
    await openAddress("/calendar?day=2026-12-11");
    await screen.findByRole("region", { name: "Friday, December 11" });

    const friday = allDayGroup("Friday, December 11");
    const count = await within(friday).findByRole("button", { name: copy.calendar.toDo(6) });
    expect(within(friday).getAllByRole("button")).toEqual([count]);
    expect(document.getElementById(count.getAttribute("aria-describedby") ?? "")?.textContent).toBe(`${copy.calendar.openTasks(1, 0)}, ${copy.calendar.allDayItems(5)}`);
    expect(screen.queryByRole("button", { name: new RegExp(`, ${copy.terms.followUp.title.one}, `) })).toBeNull();
    expect(screen.queryByText(copy.calendar.moreShort(2))).toBeNull();

    fireEvent.click(count);
    const sheet = await screen.findByRole("dialog", { name: "Friday, December 11" });
    expect(rowTitles(within(sheet).getAllByRole("region")[1] as HTMLElement)).toEqual(["Alpha", "Bravo", "Charlie", "Delta", "Echo"]);
  });
});

test("on a phone Day view the head is one pressable row: All Day in the time gutter, what is left to do and how much is overdue, and no weekday or date, which the page title carries; it opens the day's sheet", async () => {
  setup({ tasks: someTasks() });
  await onPhone(async () => {
    await openAddress("/calendar?day=2026-12-09");
    const count = await within(await waitFor(today)).findByRole("button", { name: `${copy.calendar.toDo(4)}${copy.common.listSeparator}${copy.calendar.overdueCount(2)}` });
    expect(count.querySelector(".text-overdue")?.textContent).toBe(copy.calendar.overdueCount(2));
    const head = document.querySelector<HTMLElement>("[data-slot=calendar-head]") as HTMLElement;
    expect(head.querySelector("[data-slot=calendar-day-head]")).toBeNull();
    expect(head.textContent).not.toMatch(/Wednesday|Wed|\b9\b/);
    expect(head.querySelector("[data-slot=calendar-all-day]")?.textContent).toBe(copy.calendar.allDayLabel);

    fireEvent.click(count);
    expect(await screen.findByRole("dialog", { name: todayName })).toBeDefined();
  });
});

test("on a phone Day view a row whose open items are all overdue reads only how many are overdue", async () => {
  setup({ tasks: [taskRecord(420, "Send the deck", taskDay("2026-12-07")), taskRecord(421, "Call Nora", taskDay("2026-12-08"))] });
  await onPhone(async () => {
    await openAddress("/calendar?day=2026-12-09");
    const count = await within(await waitFor(today)).findByRole("button", { name: copy.calendar.overdueCount(2) });
    expect(count.querySelector(".text-overdue")?.textContent).toBe(copy.calendar.overdueCount(2));
  });
});

test("on a phone Day view a press on All Day in the time gutter opens the day's sheet, as the row does", async () => {
  setup({ tasks: someTasks() });
  await onPhone(async () => {
    await openAddress("/calendar?day=2026-12-09");
    await within(await waitFor(today)).findByRole("button", { name: `${copy.calendar.toDo(4)}${copy.common.listSeparator}${copy.calendar.overdueCount(2)}` });
    fireEvent.click(document.querySelector("[data-slot=calendar-all-day]") as HTMLElement);
    expect(await screen.findByRole("dialog", { name: todayName })).toBeDefined();
  });
});

test("on a phone Day view an empty day's row reads Add Task and opens the day's sheet", async () => {
  setup({ tasks: someTasks() });
  await onPhone(async () => {
    await openAddress("/calendar?day=2026-12-12");
    const saturday = await waitFor(() => allDayGroup("Saturday, December 12"));
    const add = await within(saturday).findByRole("button", { name: copy.records.tasks.add });
    expect(add.dataset.tone).toBe("empty");
    expect(within(saturday).getAllByRole("button")).toEqual([add]);
    fireEvent.click(add);
    expect(await screen.findByRole("dialog", { name: "Saturday, December 12" })).toBeDefined();
  });
});

test("in Day view today's chip counts the Tasks from before, and its header opens them", async () => {
  setup({ tasks: someTasks() });
  await openCalendar("/calendar?view=day");

  expect(await within(today()).findByRole("button", { name: copy.calendar.openTasks(4, 2) })).toBeDefined();
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.tasksOn(todayName) }));
  expect(rowTitles(await dayTasks(todayName))).toEqual(["Renew", "Late reply", "Tidy", "Call back"]);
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

test("date steps take the place of the address, so Back leaves the Calendar rather than walking back through days", async () => {
  await openCalendar();
  await screen.findByRole("button", { name: blockName("Outreach") });
  const entries = window.history.length;

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextWeek }));
  await waitFor(() => expect(address()).toBe("/calendar?day=2026-12-16"));
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextWeek }));
  await waitFor(() => expect(address()).toBe("/calendar?day=2026-12-23"));
  fireEvent.click(screen.getByRole("button", { name: copy.common.when.today }));
  await waitFor(() => expect(address()).toBe("/calendar"));
  expect(window.history.length).toBe(entries);
});

const pickedView = (name: string) => within(document.querySelector(`[role=radiogroup][aria-label="${copy.calendar.view}"]`) as HTMLElement).getByRole("radio", { name, hidden: true });

test("an open Block stays open through a Day and Week switch, and Day shows the Block's day", async () => {
  await openCalendar("/calendar?view=week");
  fireEvent.click(await screen.findByRole("button", { name: blockName("Interview Prep") }));
  await screen.findByRole("dialog", { name: "Interview Prep" });

  fireEvent.click(pickedView(copy.calendar.dayView));
  await waitFor(() => expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({ view: "day", block: prep.id, day: "2026-12-09" }));
  expect(await screen.findByRole("heading", { level: 2, name: dayTitle("2026-12-09"), hidden: true })).toBeDefined();
  expect(screen.getByRole("dialog", { name: "Interview Prep" })).toBeDefined();

  fireEvent.click(pickedView(copy.calendar.weekView));
  await waitFor(() => expect(new URLSearchParams(window.location.search).get("view")).toBe("week"));
  expect(await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7"), hidden: true })).toBeDefined();
  expect(screen.getByRole("dialog", { name: "Interview Prep" })).toBeDefined();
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
const tick = (title: string) => screen.getByRole("checkbox", { name: title });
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

  fireEvent.click(within(surface).getByRole("checkbox", { name: "Tidy" }));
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

test("in a day's Tasks a tick leaves every row where it was, so a quick second tap on the next row ticks that row", async () => {
  setup({ tasks: someTasks() });
  await openCalendar();
  fireEvent.click(await within(today()).findByRole("button", { name: copy.calendar.openTasks(4, 2) }));
  const surface = await dayTasks(todayName);
  expect(rowTitles(surface)).toEqual(["Renew", "Late reply", "Tidy", "Call back"]);
  const reads = datedReads().length;

  fireEvent.click(within(surface).getAllByRole("checkbox")[0] as HTMLElement);
  await waitFor(() => expect(datedReads().length).toBeGreaterThan(reads));
  await waitFor(() => expect(tick("Renew").getAttribute("aria-checked")).toBe("true"));
  expect(rowTitles(surface)).toEqual(["Renew", "Late reply", "Tidy", "Call back"]);
  fireEvent.click(within(surface).getAllByRole("checkbox")[1] as HTMLElement);

  await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH").map((write) => write.url)).toEqual([`/api/entities/tasks/${testId(401)}`, `/api/entities/tasks/${testId(402)}`]));
  await waitFor(() => expect(tick("Late reply").getAttribute("aria-checked")).toBe("true"));
  expect(rowTitles(surface)).toEqual(["Renew", "Late reply", "Tidy", "Call back"]);
  expect(tick("Tidy").getAttribute("aria-checked")).toBe("false");
});

test("a repeating Task from before today counts once, on today, and on each later day ahead, where its row has no tick and opens the Task; its missed days show nothing", async () => {
  setup({ tasks: [taskRecord(410, "Stretch", { ...taskDay("2026-12-07"), repeat: "daily" })] });
  await openCalendar();

  expect(await within(today()).findByRole("button", { name: copy.calendar.openTasks(1, 1) })).toBeDefined();
  expect(
    within(allDayGroup("Tuesday, December 8"))
      .getAllByRole("button")
      .map((button) => button.getAttribute("aria-label")),
  ).toEqual([expect.stringMatching(followUpName)]);
  for (const day of ["Thursday, December 10", "Sunday, December 13"]) expect(within(allDayGroup(day)).getByRole("button", { name: copy.calendar.openTasks(1, 0) })).toBeDefined();

  fireEvent.click(within(allDayGroup("Thursday, December 10")).getByRole("button", { name: copy.calendar.openTasks(1, 0) }));
  const ahead = await dayTasks("Thursday, December 10");
  expect(rowTitles(ahead)).toEqual(["Stretch"]);
  expect(within(ahead).queryByRole("checkbox")).toBeNull();
  fireEvent.click(within(ahead).getByRole("link", { name: /^Stretch/ }));
  await waitFor(() => expect(address()).toBe(`/tasks/${testId(410)}`));
});

test("a tick on a repeating Task carried to today moves it to its next day, and its row stays ticked where it was until the Calendar is left", async () => {
  setup({ tasks: [taskRecord(410, "Stretch", { ...taskDay("2026-12-07"), repeat: "daily" }), taskRecord(411, "Tidy", taskDay("2026-12-09"))] });
  await openCalendar();
  fireEvent.click(await within(today()).findByRole("button", { name: copy.calendar.openTasks(2, 1) }));
  const surface = await dayTasks(todayName);
  expect(rowTitles(surface)).toEqual(["Stretch", "Tidy"]);
  const reads = datedReads().length;

  fireEvent.click(tick("Stretch"));

  await waitFor(() =>
    expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([
      { method: "PATCH", url: `/api/entities/tasks/${testId(410)}`, body: { day: { ...taskDay("2026-12-10"), repeat: "daily" }, state: "open" } },
    ]),
  );
  await waitFor(() => expect(datedReads().length).toBeGreaterThan(reads));
  await waitFor(() => expect(tick("Stretch").getAttribute("aria-checked")).toBe("true"));
  expect(rowTitles(surface)).toEqual(["Stretch", "Tidy"]);
  expect(within(allDayGroup("Thursday, December 10")).getByRole("button", { name: copy.calendar.openTasks(1, 0) })).toBeDefined();
});

test("unticking the held row of a repeating Task puts it back on the day it had, open", async () => {
  setup({ tasks: [taskRecord(410, "Stretch", { ...taskDay("2026-12-07"), repeat: "daily" })] });
  await openCalendar();
  fireEvent.click(await within(today()).findByRole("button", { name: copy.calendar.openTasks(1, 1) }));
  await dayTasks(todayName);
  const patches = () => api.writes.filter((write) => write.method === "PATCH");

  fireEvent.click(tick("Stretch"));
  await waitFor(() => expect(patches()).toHaveLength(1));
  await waitFor(() => expect(tick("Stretch").getAttribute("aria-checked")).toBe("true"));
  fireEvent.click(tick("Stretch"));

  await waitFor(() => expect(patches()[1]).toEqual({ method: "PATCH", url: `/api/entities/tasks/${testId(410)}`, body: { day: { ...taskDay("2026-12-07"), repeat: "daily" }, state: "open" } }));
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

const onPhone = async (run: () => Promise<void>) => {
  const width = window.innerWidth;
  window.innerWidth = 360;
  try {
    await run();
  } finally {
    window.innerWidth = width;
  }
};
const fiveFollowUps = () =>
  ["Alpha", "Bravo", "Charlie", "Delta", "Echo"].map((name, index) =>
    testRecord(300 + index, { ...emptyEntityValues(contactType), name, followUp: { at: at("2026-12-11", 0), timed: false, note: null } }),
  );

test("on a phone each day shows one chip counting its open Tasks and other all-day items, with no name chips and nothing folded", async () => {
  setup({ tasks: someTasks(), contacts: fiveFollowUps() });
  await onPhone(async () => {
    await openAddress("/calendar?view=week");
    await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });

    const chip = await within(today()).findByRole("button", { name: copy.calendar.openTasks(4, 2) });
    expect(chip.dataset.tone).toBe("overdue");
    expect(chip.textContent).toContain("4");
    expect(within(allDayGroup("Tuesday, December 8")).getByRole("button", { name: copy.calendar.allDayItems(1) }).dataset.tone).toBe("open");
    expect(within(allDayGroup("Friday, December 11")).getByRole("button", { name: copy.calendar.allDayItems(5) }).textContent).toContain("5");
    expect(within(allDayGroup("Monday, December 7")).getByRole("button", { name: copy.calendar.doneTasks(1) }).dataset.tone).toBe("done");
    expect(within(allDayGroup("Thursday, December 10")).queryByRole("button")).toBeNull();
    expect(screen.queryByRole("button", { name: followUpName })).toBeNull();
    expect(screen.queryByRole("button", { name: copy.calendar.showAll })).toBeNull();
    expect(screen.queryByText(copy.calendar.more(2))).toBeNull();
  });
});

test("on a phone the chip opens the day's sheet: Tasks first with Add Task, then each other kind with full names, each opening its record; Back comes to the chip", async () => {
  setup({ tasks: [taskRecord(410, "Send the deck", taskDay("2026-12-11"))], contacts: fiveFollowUps() });
  await onPhone(async () => {
    await openAddress("/calendar?view=week");
    await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });

    const friday = allDayGroup("Friday, December 11");
    fireEvent.click(await within(friday).findByRole("button", { name: `${copy.calendar.openTasks(1, 0)}, ${copy.calendar.allDayItems(5)}` }));
    const sheet = await screen.findByRole("dialog", { name: "Friday, December 11" });
    const groups = within(sheet).getAllByRole("region");
    expect(groups.map((group) => group.getAttribute("aria-labelledby") && within(group).getByRole("heading").textContent)).toEqual([copy.terms.task.title.many, copy.terms.followUp.title.many]);
    expect(within(groups[0] as HTMLElement).getByRole("textbox", { name: copy.records.tasks.add })).toBeDefined();
    expect(rowTitles(groups[0] as HTMLElement)).toEqual(["Send the deck"]);
    expect(rowTitles(groups[1] as HTMLElement)).toEqual(["Alpha", "Bravo", "Charlie", "Delta", "Echo"]);

    fireEvent.click(within(groups[1] as HTMLElement).getByRole("link", { name: /^Charlie/ }));
    await waitFor(() => expect(address()).toBe(`/contacts/${testId(302)}`));
    act(() => window.history.back());
    await waitFor(() => expect(address()).toBe("/calendar?view=week"));
    await waitFor(() => expect(document.activeElement?.getAttribute("data-day")).toBe("2026-12-11"));
  });
});

test("on a phone with Tasks hidden the chip counts the other items and its sheet has no Add Task", async () => {
  setup({ tasks: someTasks() });
  localStorage.setItem("calendarHidden", JSON.stringify(["day"]));
  await onPhone(async () => {
    await openAddress("/calendar?view=week");
    await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });

    const chip = await within(allDayGroup("Tuesday, December 8")).findByRole("button", { name: copy.calendar.allDayItems(1) });
    expect(within(today()).queryByRole("button")).toBeNull();
    fireEvent.click(chip);
    const sheet = await screen.findByRole("dialog", { name: "Tuesday, December 8" });
    expect(within(sheet).queryByRole("textbox")).toBeNull();
    expect(within(sheet).getByRole("link", { name: /Northpeak/ })).toBeDefined();
  });
});

test("on a phone with Tasks hidden a day's header opens its sheet when the day holds an all-day item, and is plain when it holds none", async () => {
  setup({ tasks: someTasks() });
  localStorage.setItem("calendarHidden", JSON.stringify(["day"]));
  await onPhone(async () => {
    await openAddress("/calendar?view=week");
    await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });
    await within(allDayGroup("Tuesday, December 8")).findByRole("button", { name: copy.calendar.allDayItems(1) });

    expect(screen.queryByRole("button", { name: "Thursday, December 10" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Tuesday, December 8" }));
    const sheet = await screen.findByRole("dialog", { name: "Tuesday, December 8" });
    expect(within(sheet).getByRole("link", { name: /Northpeak/ })).toBeDefined();
  });
});

test("on a phone a day's count leaves out what is done, of every kind, and looks done when all it holds is done", async () => {
  const reminder = (n: number, title: string, day: string, state: string) =>
    testRecord(n, { ...emptyEntityValues(noteType), title, reminder: { at: `${day}T00:00:00.000Z`, timed: false, repeat: "never", days: [], anchor: null }, state });
  setup({ notes: [reminder(430, "Sent it", "2026-12-10", "done"), reminder(431, "Pay rent", "2026-12-11", "open")], tasks: [taskRecord(432, "Filed", taskDay("2026-12-11"), "done")] });
  await onPhone(async () => {
    await openAddress("/calendar?view=week");
    await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });

    const thursday = await within(allDayGroup("Thursday, December 10")).findByRole("button", { name: copy.calendar.allDayDone(1) });
    expect(thursday.dataset.tone).toBe("done");
    const friday = within(allDayGroup("Friday, December 11")).getByRole("button", { name: copy.calendar.allDayItems(1) });
    expect(friday.dataset.tone).toBe("open");
    expect(friday.textContent).toContain("1");
  });
});

test("in a week before today an open Task shows on its own day, red, in the chip, the sheet and the panel, and one added to a day there stays", async () => {
  setup({ tasks: [taskRecord(440, "Missed", taskDay("2026-12-02"))] });
  localStorage.setItem("calendarTasksPanel", "open");
  await onWide(async () => {
    await openCalendar("/calendar?day=2026-12-02");
    const wednesday = allDayGroup("Wednesday, December 2");
    const chip = await within(wednesday).findByRole("button", { name: copy.calendar.openTasks(1, 1) });
    expect(chip.dataset.tone).toBe("overdue");
    expect(within(panel()).queryByRole("region", { name: copy.calendar.overdue })).toBeNull();
    expect(rowTitles(within(panel()).getByRole("region", { name: "Wednesday, December 2" }))).toEqual(["Missed"]);

    fireEvent.click(chip);
    const surface = await dayTasks("Wednesday, December 2");
    expect(rowTitles(surface)).toEqual(["Missed"]);
    const box = within(surface).getByRole("textbox", { name: copy.records.tasks.add });
    fireEvent.change(box, { target: { value: "Late too" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(rowTitles(within(panel()).getByRole("region", { name: "Wednesday, December 2" })).toSorted()).toEqual(["Late too", "Missed"]));
    expect(await within(wednesday).findByRole("button", { name: copy.calendar.openTasks(2, 2) })).toBeDefined();
  });
});

test("in the week holding today a day before today offers no Add Task, so nothing added there leaves its sheet", async () => {
  setup({ tasks: someTasks() });
  await openCalendar();
  await within(today()).findByRole("button", { name: copy.calendar.openTasks(4, 2) });

  fireEvent.click(within(allDayGroup("Monday, December 7")).getByRole("button", { name: copy.calendar.doneTasks(1) }));
  const surface = await dayTasks("Monday, December 7");
  expect(rowTitles(surface)).toEqual(["Filed"]);
  expect(within(surface).queryByRole("textbox")).toBeNull();
});

const undatedReads = () => api.fetch.mock.calls.filter(([url]) => url === undatedPath);
const onWide = async (run: () => Promise<void>) => {
  const width = window.innerWidth;
  window.innerWidth = 1440;
  try {
    await run();
  } finally {
    window.innerWidth = width;
  }
};
const panel = () => screen.getByRole("complementary", { name: copy.calendar.tasksPanel });

test("the Tasks panel is offered only on a wide screen, reads Tasks with no day only while open, lists a past day of this week only when it holds Tasks, with no Add Task, and stays open on this device", async () => {
  setup({ tasks: someTasks() });
  await openCalendar();
  await screen.findByRole("button", { name: blockName("Outreach") });
  expect(screen.queryByRole("button", { name: copy.calendar.tasksPanel })).toBeNull();
  cleanup();
  api.fetch.mockClear();

  await onWide(async () => {
    await openCalendar();
    await screen.findByRole("button", { name: blockName("Outreach") });
    await waitFor(() => expect(datedReads()).toHaveLength(3));
    const toggle = screen.getByRole("button", { name: copy.calendar.tasksPanel });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByRole("complementary")).toBeNull();
    expect(undatedReads()).toHaveLength(0);

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-pressed")).toBe("true");
    const groups = () => within(panel()).getAllByRole("region");
    await waitFor(() => expect(within(panel()).getByRole("region", { name: copy.calendar.noDate }).textContent).toContain("Someday"));
    expect(undatedReads()).toHaveLength(1);
    expect(datedReads()).toHaveLength(3);
    expect(groups().map((group) => group.getAttribute("aria-labelledby") && within(group).getByRole("heading").getAttribute("aria-label"))).toEqual([
      null,
      "Monday, December 7",
      todayName,
      "Thursday, December 10",
      "Friday, December 11",
      "Saturday, December 12",
      "Sunday, December 13",
      null,
    ]);
    expect(rowTitles(within(panel()).getByRole("region", { name: copy.calendar.overdue }))).toEqual(["Renew", "Late reply"]);
    expect(rowTitles(within(panel()).getByRole("region", { name: todayName }))).toEqual(["Tidy", "Call back"]);
    expect(rowTitles(within(panel()).getByRole("region", { name: "Monday, December 7" }))).toEqual(["Filed"]);
    expect(within(panel()).getByRole("region", { name: "Saturday, December 12" }).querySelector("li")).toBeNull();
    expect(within(within(panel()).getByRole("region", { name: "Monday, December 7" })).queryByRole("textbox")).toBeNull();
    expect(within(panel()).getAllByRole("textbox", { name: copy.records.tasks.add })).toHaveLength(6);

    cleanup();
    await openCalendar();
    expect(await screen.findByRole("complementary", { name: copy.calendar.tasksPanel })).toBeDefined();
  });
});

test("a tick in the panel moves the day's chip at once; Add Task in a day fills that day, in No Date none", async () => {
  setup({ tasks: someTasks() });
  localStorage.setItem("calendarTasksPanel", "open");
  const held = hold();
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") await held.promise;
    return rest(url, init);
  });
  await onWide(async () => {
    await openCalendar();
    await within(today()).findByRole("button", { name: copy.calendar.openTasks(4, 2) });

    fireEvent.click(within(panel()).getByRole("checkbox", { name: "Tidy" }));
    expect(await within(today()).findByRole("button", { name: copy.calendar.openTasks(3, 2) })).toBeDefined();
    await act(async () => held.release());
    await waitFor(() => expect(api.writes.filter((write) => write.method === "PATCH")).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(404)}`, body: { state: "done" } }]));

    const add = (group: string, title: string) => {
      const box = within(within(panel()).getByRole("region", { name: group })).getByRole("textbox", { name: copy.records.tasks.add });
      fireEvent.change(box, { target: { value: title } });
      fireEvent.keyDown(box, { key: "Enter" });
    };
    add("Thursday, December 10", "Plan the week");
    await waitFor(() => expect(api.writes.filter((write) => write.method === "POST")).toHaveLength(1));
    add(copy.calendar.noDate, "Someday too");
    await waitFor(() => expect(api.writes.filter((write) => write.method === "POST")).toHaveLength(2));
    const [day, none] = api.writes.filter((write) => write.method === "POST");
    expect(day?.body).toMatchObject({ title: "Plan the week", day: { at: "2026-12-10T00:00:00.000Z", timed: false } });
    expect(none?.body).toEqual({ title: "Someday too" });
    expect(await within(within(panel()).getByRole("region", { name: "Thursday, December 10" })).findByRole("link", { name: /^Plan the week/ })).toBeDefined();
    await waitFor(() => expect(rowTitles(within(panel()).getByRole("region", { name: copy.calendar.noDate }))).toEqual(["Someday", "Someday too"]));
  });
});

test("in Day view the Tasks panel lists the shown day, Overdue only on today, and a past day of this week with no Add Task", async () => {
  setup({ tasks: someTasks() });
  localStorage.setItem("calendarTasksPanel", "open");
  await onWide(async () => {
    const groups = () => within(panel()).getAllByRole("region").length;
    await openCalendar("/calendar?view=day");
    await within(panel()).findByRole("region", { name: todayName });
    expect(rowTitles(within(panel()).getByRole("region", { name: copy.calendar.overdue }))).toEqual(["Renew", "Late reply"]);
    expect(groups()).toBe(3);
    cleanup();

    await openCalendar("/calendar?view=day&day=2026-12-07");
    await within(panel()).findByRole("region", { name: "Monday, December 7" });
    expect(within(panel()).queryByRole("region", { name: copy.calendar.overdue })).toBeNull();
    expect(groups()).toBe(2);
    expect(within(within(panel()).getByRole("region", { name: "Monday, December 7" })).queryByRole("textbox")).toBeNull();
  });
});

test("the panel follows the pager to the next week", async () => {
  setup({ tasks: [...someTasks(), taskRecord(420, "Next week one", taskDay("2026-12-15"))] });
  localStorage.setItem("calendarTasksPanel", "open");
  await onWide(async () => {
    await openCalendar();
    await within(panel()).findByRole("region", { name: todayName });

    fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextWeek }));
    await waitFor(() => expect(within(panel()).queryByRole("region", { name: todayName })).toBeNull());
    expect(within(panel()).queryByRole("region", { name: copy.calendar.overdue })).toBeNull();
    expect(rowTitles(within(panel()).getByRole("region", { name: "Tuesday, December 15" }))).toEqual(["Next week one"]);
  });
});

test("on a wide screen Enter on a Block moves focus into its panel; a press with the pointer leaves it on the Block", async () => {
  await onWide(async () => {
    await openCalendar();
    const block = await screen.findByRole("button", { name: blockName("Outreach") });
    act(() => block.focus());
    fireEvent.keyDown(block, { key: "Enter" });
    fireEvent.click(block);
    const panel = await screen.findByRole("region", { name: "Outreach" });
    await waitFor(() => expect(document.activeElement).toBe(panel));

    fireEvent.click(within(panel).getByRole("button", { name: copy.common.close }));
    await waitFor(() => expect(document.activeElement).toBe(block));
    fireEvent.pointerDown(block);
    fireEvent.click(block);
    await screen.findByRole("region", { name: "Outreach" });
    expect(document.activeElement).toBe(block);
  });
});

test("the Tasks panel steps aside while a Block's panel is open and comes back when it closes", async () => {
  localStorage.setItem("calendarTasksPanel", "open");
  await onWide(async () => {
    await openCalendar();
    expect(await screen.findByRole("complementary", { name: copy.calendar.tasksPanel })).toBeDefined();

    fireEvent.click(await screen.findByRole("button", { name: blockName("Outreach") }));
    await waitFor(() => expect(address()).toBe(`/calendar?block=${outreach.id}`));
    await waitFor(() => expect(screen.queryByRole("complementary", { hidden: true })).toBeNull());
    expect(screen.getByRole("button", { name: copy.calendar.tasksPanel, hidden: true }).getAttribute("aria-pressed")).toBe("false");

    act(() => window.history.back());
    await waitFor(() => expect(address()).toBe("/calendar"));
    expect(await screen.findByRole("complementary", { name: copy.calendar.tasksPanel })).toBeDefined();
    expect(screen.getByRole("button", { name: copy.calendar.tasksPanel }).getAttribute("aria-pressed")).toBe("true");
  });
});

test("pressing the Tasks toggle while a Block's panel is open closes the Block and shows the Tasks, one side panel at a time", async () => {
  await onWide(async () => {
    await openCalendar();
    fireEvent.click(await screen.findByRole("button", { name: blockName("Outreach") }));
    await waitFor(() => expect(address()).toBe(`/calendar?block=${outreach.id}`));
    const toggle = screen.getByRole("button", { name: copy.calendar.tasksPanel, hidden: true });
    expect(toggle.getAttribute("aria-pressed")).toBe("false");

    fireEvent.click(toggle);

    await waitFor(() => expect(address()).toBe("/calendar"));
    expect(await screen.findByRole("complementary", { name: copy.calendar.tasksPanel })).toBeDefined();
    expect(screen.getByRole("button", { name: copy.calendar.tasksPanel }).getAttribute("aria-pressed")).toBe("true");
    expect(localStorage.getItem("calendarTasksPanel")).toBe("open");
  });
});
