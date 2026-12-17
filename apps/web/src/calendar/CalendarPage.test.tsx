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
  type HandGoal,
  handGoalsPath,
  noteType,
  optionLists,
  organizationType,
  settingDefaults,
  taskType,
  wallInstant,
} from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserTimeZone } from "../api/client";
import { api, hold, openAddress, resetPage, serve, toastOf, watchUndo } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { type FakeGoalsApi, fakeGoalsApi } from "../goals/fake-api";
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
let goals: FakeGoalsApi;

function setup(records: Record<string, EntityRecord[]> = {}, handGoals: HandGoal[] = []) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  settings = Object.assign(lists.settings, settingDefaults);
  const views = fakeViewsApi([], lists.fetch);
  goals = fakeGoalsApi({ goals: handGoals, today: "2026-12-09" });
  serve({
    records: { organizations: [northpeak], applications: [application], blocks: [outreach, prep, nextWeek], ...records },
    fallback: (url, init) => (url.startsWith(handGoalsPath) ? goals.fetch(url, init) : views.fetch(url, init)),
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
const contactFollowUp = new RegExp(`, ${copy.terms.followUp.title.one}, `);
const fiveFollowUps = () =>
  ["Alpha", "Bravo", "Charlie", "Delta", "Echo"].map((name, index) =>
    testRecord(300 + index, { ...emptyEntityValues(contactType), name, followUp: { at: at("2026-12-11", 0), timed: false, note: null } }),
  );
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

const headerDates = () => document.querySelector("header p")?.textContent;

test("on a phone the page title is Calendar with the dates shown beside it, the year only when not this year and not across two years", async () => {
  const width = window.innerWidth;
  window.innerWidth = 360;
  const dates = (text: string) => waitFor(() => expect(headerDates()).toBe(text));
  try {
    await openAddress("/calendar?view=week");
    await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });
    await screen.findByRole("heading", { level: 1, name: copy.app.nav.calendar });
    await dates(formatDayRange("2026-12-07", "2026-12-13", false));
    expect(document.title).toBe(copy.app.tabTitle([copy.app.nav.calendar]));
    expect(screen.queryByRole("heading", { level: 2 })).toBeNull();

    await openAddress("/calendar?view=week&day=2026-12-30");
    await dates(formatDayRange("2026-12-28", "2027-01-03", false));
    cleanup();

    await openAddress("/calendar?day=2026-12-30");
    await dates(formatDay("2026-12-30", { weekday: "short", month: "short", day: "numeric" }));
    cleanup();
    await openAddress("/calendar?day=2027-01-02");
    await dates(formatDay("2027-01-02", { weekday: "short", month: "short", day: "numeric", year: "numeric" }));
  } finally {
    window.innerWidth = width;
  }
});

test("a day in the address opens its week", async () => {
  await openCalendar("/calendar?day=2026-12-17");

  expect(await screen.findByRole("button", { name: blockName("Side Project") })).toBeDefined();
  expect(screen.getByRole("region", { name: copy.calendar.weekOf("Dec 14") })).toBeDefined();
});

const dayTitle = (day: string) => formatDay(day, { weekday: "short", month: "short", day: "numeric" });

test("from a tablet up the page header holds Calendar and the dates, and the Calendar's controls sit in the toolbar row under it: Today, Previous, Next, Planner, Day | Week, Show and New Block", async () => {
  await openCalendar("/calendar?day=2026-12-10");
  await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });
  const header = document.querySelector("header") as HTMLElement;
  const toolbar = document.querySelector("[data-slot=list-toolbar]") as HTMLElement;
  expect(within(header).getByRole("heading", { level: 1, name: copy.app.nav.calendar })).toBeDefined();
  expect(headerDates()).toBe(formatDayRange("2026-12-07", "2026-12-13", false));
  const row = within(toolbar);
  const shown = [
    row.getByRole("button", { name: copy.common.when.today }),
    row.getByRole("button", { name: copy.calendar.previousWeek }),
    row.getByRole("button", { name: copy.calendar.nextWeek }),
    row.getByRole("link", { name: copy.app.nav.planner }),
    row.getByRole("radiogroup", { name: copy.calendar.view }),
    row.getByRole("button", { name: copy.calendar.show }),
    row.getByRole("button", { name: copy.records.page.new(copy.terms.block) }),
  ];
  for (const [index, each] of shown.entries()) if (index > 0) expect((shown[index - 1] as HTMLElement).compareDocumentPosition(each) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  for (const each of shown) expect(header.contains(each)).toBe(false);
});

test("Planner in the toolbar opens the Planner, on a phone too, and Back comes back to the Calendar", async () => {
  for (const width of [1440, 412]) {
    const was = window.innerWidth;
    window.innerWidth = width;
    try {
      await openCalendar("/calendar?view=week");
      fireEvent.click(within(document.querySelector("[data-slot=list-toolbar]") as HTMLElement).getByRole("link", { name: copy.app.nav.planner }));
      expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.planner })).toBeDefined();
      expect(window.location.pathname).toBe("/planner");

      act(() => window.history.back());
      expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.calendar })).toBeDefined();
      await waitFor(() => expect(address()).toBe("/calendar?view=week"));
    } finally {
      window.innerWidth = was;
      cleanup();
    }
  }
});

const viewSwitch = () => screen.getByRole("radiogroup", { name: copy.calendar.view });

test("Day view draws the one day from the week's read, with no read of its own", async () => {
  await openCalendar("/calendar?view=day&day=2026-12-09");

  const region = await screen.findByRole("region", { name: todayName });
  expect(await within(region).findByRole("button", { name: blockName("Interview Prep") })).toBeDefined();
  expect(region.querySelectorAll("[data-step='0'] fieldset[data-day]")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: blockName("Outreach") })).toBeNull();
  expect(screen.queryByRole("button", { name: followUpName })).toBeNull();
  expect(headerDates()).toBe(dayTitle("2026-12-09"));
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
  expect(headerDates()).toBe(dayTitle("2026-12-13"));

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

test("on a phone Day view the head is one row: the date, the day's all-day items, and how many Tasks are open and overdue; the whole row opens the day's sheet, with no Tasks by name and nothing to fold", async () => {
  setup({ tasks: someTasks(), contacts: fiveFollowUps() });
  await onPhone(async () => {
    await openAddress("/calendar?day=2026-12-08");
    await screen.findByRole("region", { name: "Tuesday, December 8" });

    const tuesday = allDayGroup("Tuesday, December 8");
    const row = await within(tuesday).findByRole("button", { name: `Tuesday, December 8, ${copy.calendar.openTasks(1, 1)}, ${copy.calendar.allDayItems(1)}` });
    expect(row.textContent).toContain("8");
    expect(row.textContent).toContain(copy.calendar.openTasks(1, 1));
    expect(within(row).getByText(copy.calendar.overdueCount(1)).className).toContain("text-overdue");
    expect(row.textContent).toContain("Northpeak");
    expect(within(tuesday).getAllByRole("button")).toEqual([row]);
    expect(screen.queryByRole("checkbox")).toBeNull();

    fireEvent.click(row);
    const sheet = await screen.findByRole("dialog", { name: "Tuesday, December 8" });
    expect(within(sheet).getByRole("textbox", { name: copy.records.tasks.add })).toBeDefined();
  });
});

test("on a phone Day view the head shows the first all-day item whole or cut with an ellipsis, and the rest as one +N", async () => {
  setup({ contacts: fiveFollowUps() });
  await onPhone(async () => {
    await openAddress("/calendar?day=2026-12-11");
    await screen.findByRole("region", { name: "Friday, December 11" });
    const row = await within(allDayGroup("Friday, December 11")).findByRole("button", { name: `Friday, December 11, ${copy.calendar.allDayItems(5)}` });
    expect(row.textContent).toContain("+4");
    const shown = ["Alpha", "Bravo", "Charlie", "Delta", "Echo"].filter((name) => row.textContent?.includes(name));
    expect(shown).toHaveLength(1);
    expect(within(row).getByText(new RegExp(shown[0] ?? "")).className).toContain("truncate");
  });
});

test("on a phone Day view a day with no Tasks shows only its date, and the row still opens the sheet to add one", async () => {
  setup({ tasks: someTasks() });
  await onPhone(async () => {
    await openAddress("/calendar?day=2026-12-10");
    await screen.findByRole("region", { name: "Thursday, December 10" });

    const row = await within(allDayGroup("Thursday, December 10")).findByRole("button", { name: "Thursday, December 10" });
    expect(row.querySelector("[data-weekday=short]")?.textContent).toBe("Thu");
    expect(row.textContent).toMatch(/10$/);
    expect(row.querySelector("svg")).toBeNull();
    fireEvent.click(row);
    expect(await screen.findByRole("dialog", { name: "Thursday, December 10" })).toBeDefined();
  });
});

test("the day sheet's No Tasks line goes while a typed Task waits to be read back", async () => {
  setup({ tasks: someTasks() });
  await onPhone(async () => {
    await openAddress("/calendar?day=2026-12-10");
    await screen.findByRole("region", { name: "Thursday, December 10" });
    fireEvent.click(await within(allDayGroup("Thursday, December 10")).findByRole("button", { name: "Thursday, December 10" }));
    const sheet = await screen.findByRole("dialog", { name: "Thursday, December 10" });
    const none = copy.lists.empty.none(copy.terms.task.title.many);
    expect(within(sheet).getByText(none)).toBeDefined();
    const rest = globalThis.fetch;
    const read = hold();
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url.startsWith("/api/dated?") && posts().length > 0) await read.promise;
      return rest(url, init);
    });

    const box = within(sheet).getByRole("textbox", { name: copy.records.tasks.add });
    fireEvent.change(box, { target: { value: "Plan the week" } });
    fireEvent.keyDown(box, { key: "Enter" });
    await waitFor(() => expect(posts()).toHaveLength(1));
    await act(async () => {});
    expect(within(sheet).getByText("Plan the week").closest("[data-slot=pending-task]")).not.toBeNull();
    expect(within(sheet).queryByText(none)).toBeNull();

    act(() => read.release());
    await waitFor(() => expect(sheet.querySelector("[data-slot=pending-task]")).toBeNull());
    expect(within(sheet).queryByText(none)).toBeNull();
  });
});

test("in Day view today lists only its own Tasks; open ones from before stay on their own days", async () => {
  setup({ tasks: someTasks() });
  await openCalendar("/calendar?view=day");

  await waitFor(() => expect(panelTitles(dayPanel("Wednesday, Dec 9"))).toEqual(["Tidy", "Write back"]));
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.previousDay }));
  await waitFor(() => expect(panelTitles(dayPanel("Tuesday, Dec 8"))).toEqual(["Late reply"]));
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
  expect(region.querySelectorAll("[data-slot=skeleton]").length).toBeGreaterThan(0);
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
  await waitFor(() => expect(headerDates()).toBe(dayTitle("2026-12-09")));
  expect(screen.getByRole("dialog", { name: "Interview Prep" })).toBeDefined();

  fireEvent.click(pickedView(copy.calendar.weekView));
  await waitFor(() => expect(new URLSearchParams(window.location.search).get("view")).toBe("week"));
  expect(await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7"), hidden: true })).toBeDefined();
  expect(screen.getByRole("dialog", { name: "Interview Prep" })).toBeDefined();
});

test("closing a Block keeps the view picked while it was open, by Close and by Back", async () => {
  await openCalendar("/calendar?view=week");
  fireEvent.click(await screen.findByRole("button", { name: blockName("Interview Prep") }));
  await screen.findByRole("dialog", { name: "Interview Prep" });
  fireEvent.click(pickedView(copy.calendar.dayView));
  await waitFor(() => expect(new URLSearchParams(window.location.search).get("view")).toBe("day"));

  fireEvent.click(within(await screen.findByRole("dialog", { name: "Interview Prep" })).getByRole("button", { name: copy.common.close }));
  await waitFor(() => expect(address()).toBe("/calendar?view=day&day=2026-12-09"));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  fireEvent.click(await screen.findByRole("button", { name: blockName("Interview Prep") }));
  await screen.findByRole("dialog", { name: "Interview Prep" });
  fireEvent.click(pickedView(copy.calendar.weekView));
  await waitFor(() => expect(new URLSearchParams(window.location.search).get("view")).toBe("week"));

  act(() => window.history.back());
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(address()).toBe("/calendar?view=week&day=2026-12-09"));
});

test("Escape on a Block opened in Day and shown again in Week closes it on the Week, with focus on the Block", async () => {
  await openCalendar("/calendar?view=day&day=2026-12-09");
  fireEvent.click(await screen.findByRole("button", { name: blockName("Interview Prep") }));
  await screen.findByRole("dialog", { name: "Interview Prep" });
  fireEvent.click(pickedView(copy.calendar.weekView));
  await waitFor(() => expect(new URLSearchParams(window.location.search).get("view")).toBe("week"));
  const dialog = await screen.findByRole("dialog", { name: "Interview Prep" });

  fireEvent.keyDown(dialog, { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(address()).toBe("/calendar?view=week&day=2026-12-09"));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: blockName("Interview Prep") })));
});

test("a new Block keeps what was typed through a Day and Week switch", async () => {
  await openCalendar("/calendar?view=week");
  fireEvent.click(await screen.findByRole("button", { name: copy.records.page.new(copy.terms.block) }));
  const name = within(await screen.findByRole("dialog", { name: copy.records.page.new(copy.terms.block) })).getByRole("textbox", { name: copy.records.blocks.name });
  fireEvent.change(name, { target: { value: "Deep Work" } });

  fireEvent.click(pickedView(copy.calendar.dayView));
  await waitFor(() => expect(new URLSearchParams(window.location.search).get("view")).toBe("day"));

  const panel = await screen.findByRole("dialog", { name: copy.records.page.new(copy.terms.block) });
  expect((within(panel).getByRole("textbox", { name: copy.records.blocks.name }) as HTMLTextAreaElement).value).toBe("Deep Work");
  expect(api.writes.filter((write) => write.url.startsWith("/api/entities/blocks"))).toEqual([]);
});

test("Day picked with a new Block open shows the new Block's day", async () => {
  await openCalendar("/calendar?view=week");
  fireEvent.click(dayGroup("Thursday, December 10"));
  await screen.findByRole("dialog", { name: copy.records.page.new(copy.terms.block) });

  fireEvent.click(pickedView(copy.calendar.dayView));

  await waitFor(() => expect(new URLSearchParams(window.location.search).get("view")).toBe("day"));
  expect(new URLSearchParams(window.location.search).get("day")).toBe("2026-12-10");
  expect(screen.getByRole("dialog", { name: copy.records.page.new(copy.terms.block) })).toBeDefined();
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

test("past two all-day items a day shows one count of the rest, which opens the day's sheet with them all", async () => {
  setup({ contacts: fiveFollowUps() });
  await openCalendar();

  const friday = () => allDayGroup("Friday, December 11");
  await waitFor(() => expect(within(friday()).getAllByRole("button", { name: contactFollowUp })).toHaveLength(2));
  fireEvent.click(within(friday()).getByRole("button", { name: copy.calendar.more(3) }));
  const sheet = await screen.findByRole("dialog", { name: "Friday, December 11" });
  expect(rowTitles(sheet)).toEqual(["Alpha", "Bravo", "Charlie", "Delta", "Echo"]);
});

const taskDay = (day: string, hour?: number) => ({ at: hour === undefined ? `${day}T00:00:00.000Z` : at(day, hour), timed: hour !== undefined, repeat: "never", days: [], anchor: null });
const taskRecord = (n: number, title: string, day: object | null, state = "open") => testRecord(n, { ...emptyEntityValues(taskType), title, day, state });
const taskName = (title: string) => new RegExp(`^${title}, ${copy.terms.task.title.one}, `);
const todayName = copy.calendar.todayName("Wednesday, December 9");
const today = () => allDayGroup(todayName);
const headTasks = (group: HTMLElement, name: string) => within(group).getByRole("button", { name });
const headCount = (group: HTMLElement) => group.querySelector<HTMLElement>("[data-slot=calendar-head-tasks]");
async function openDaySheet(group: HTMLElement, count: string, title: string) {
  fireEvent.click(await within(group).findByRole("button", { name: count }));
  return screen.findByRole("dialog", { name: title });
}
const addIn = (surface: HTMLElement, title: string) => {
  const box = within(surface).getByRole("textbox", { name: copy.records.tasks.add });
  fireEvent.change(box, { target: { value: title } });
  fireEvent.keyDown(box, { key: "Enter" });
};
const posts = () => api.writes.filter((write) => write.method === "POST");
const patches = () => api.writes.filter((write) => write.method === "PATCH");
const rowTitles = (surface: HTMLElement) =>
  within(surface)
    .getAllByRole("link")
    .map((link) => link.querySelector("[data-slot=linked-row-title]")?.textContent);
const someTasks = () => [
  taskRecord(400, "Write back", taskDay("2026-12-09")),
  taskRecord(401, "Renew", taskDay("2026-12-02")),
  taskRecord(402, "Late reply", taskDay("2026-12-08")),
  taskRecord(403, "Filed", taskDay("2026-12-07"), "done"),
  taskRecord(404, "Tidy", taskDay("2026-12-09")),
  taskRecord(405, "Someday", null),
];

test("each day's head counts its open Tasks, red when one is from before today, or its done ones when none is open, with no names or ticks; Tasks with no day stay off, and Tasks hidden in Show take the counts off", async () => {
  setup({ tasks: someTasks() });
  await openCalendar();

  expect(await within(today()).findByRole("button", { name: copy.calendar.openTasks(2, 0) })).toBeDefined();
  expect(headTasks(allDayGroup("Tuesday, December 8"), copy.calendar.openTasks(1, 1)).className).toContain("text-overdue");
  expect(headTasks(allDayGroup("Monday, December 7"), copy.calendar.doneTasks(1))).toBeDefined();
  expect(headCount(allDayGroup("Thursday, December 10"))).toBeNull();
  expect(screen.queryByRole("checkbox")).toBeNull();
  expect(screen.queryByRole("button", { name: taskName("Tidy") })).toBeNull();
  expect(document.querySelector("[data-slot=calendar-day-count]")).toBeNull();

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
  fireEvent.click(await screen.findByRole("checkbox", { name: copy.terms.task.title.many }));
  await waitFor(() => expect(headCount(today())).toBeNull());
});

test("a Task with a time shows on the grid at its time with its tick and leaves the head's count; the tick marks it done once without opening it, and a repeating one's days ahead have no tick", async () => {
  setup({
    tasks: [taskRecord(460, "Prep call", taskDay("2026-12-09", 15)), taskRecord(461, "Tidy", taskDay("2026-12-09")), taskRecord(462, "Stretch", { ...taskDay("2026-12-09", 8), repeat: "daily" })],
  });
  await openCalendar("/calendar?view=week");
  const column = (name: string) => within(dayGroup(name));

  expect(await column(todayName).findByRole("button", { name: taskName("Prep call") })).toBeDefined();
  expect(headTasks(today(), copy.calendar.openTasks(1, 0))).toBeDefined();
  expect(within(today()).queryByRole("checkbox")).toBeNull();
  expect(column("Thursday, December 10").getByRole("button", { name: taskName("Stretch") })).toBeDefined();
  expect(column("Thursday, December 10").queryByRole("checkbox")).toBeNull();

  const tick = column(todayName).getByRole("checkbox", { name: "Prep call" });
  fireEvent.click(tick);
  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(460)}`, body: { state: "done" } }]));
  await waitFor(() => expect(column(todayName).getByRole("checkbox", { name: "Prep call" }).getAttribute("aria-checked")).toBe("true"));
  expect(address()).toBe("/calendar?view=week");
});

test("below xl a day's Tasks count opens its sheet, where a tick writes once and its row stays where it was, so a quick second tap ticks the next row", async () => {
  setup({ tasks: someTasks() });
  const held = hold();
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") await held.promise;
    return rest(url, init);
  });
  await openCalendar();
  const sheet = await openDaySheet(today(), copy.calendar.openTasks(2, 0), todayName);
  expect(rowTitles(sheet)).toEqual(["Tidy", "Write back"]);

  fireEvent.click(within(sheet).getByRole("checkbox", { name: "Tidy" }));
  expect(within(sheet).getByRole("checkbox", { name: "Tidy" }).getAttribute("aria-checked")).toBe("true");
  expect(rowTitles(sheet)).toEqual(["Tidy", "Write back"]);
  fireEvent.click(within(sheet).getByRole("checkbox", { name: "Write back" }));
  await act(async () => held.release());
  await waitFor(() => expect(patches().map((write) => write.url)).toEqual([`/api/entities/tasks/${testId(404)}`, `/api/entities/tasks/${testId(400)}`]));
  expect(patches()[0]?.body).toEqual({ state: "done" });
  await waitFor(() => expect(within(sheet).getByRole("checkbox", { name: "Write back" }).getAttribute("aria-checked")).toBe("true"));
  expect(rowTitles(sheet)).toEqual(["Tidy", "Write back"]);
  expect(address()).toBe("/calendar");
});

test("a repeating Task counts on its own day, overdue when before today, and on each day after today, where its row has no tick and opens the Task; the days between count nothing", async () => {
  setup({ tasks: [taskRecord(410, "Stretch", { ...taskDay("2026-12-07"), repeat: "daily" })] });
  await openCalendar();

  const monday = allDayGroup("Monday, December 7");
  expect((await within(monday).findByRole("button", { name: copy.calendar.openTasks(1, 1) })).className).toContain("text-overdue");
  for (const day of ["Tuesday, December 8", todayName]) expect(headCount(allDayGroup(day))).toBeNull();
  for (const day of ["Thursday, December 10", "Sunday, December 13"]) expect(headTasks(allDayGroup(day), copy.calendar.openTasks(1, 0))).toBeDefined();

  const sheet = await openDaySheet(allDayGroup("Thursday, December 10"), copy.calendar.openTasks(1, 0), "Thursday, December 10");
  expect(within(sheet).queryByRole("checkbox")).toBeNull();
  fireEvent.click(within(sheet).getByRole("link", { name: /^Stretch/ }));
  await waitFor(() => expect(address()).toBe(`/tasks/${testId(410)}`));
});

test("a tick on a repeating Task moves it to its next day, and its row stays ticked where it was until the Calendar is left", async () => {
  setup({ tasks: [taskRecord(410, "Stretch", { ...taskDay("2026-12-07"), repeat: "daily" })] });
  await openCalendar();
  const sheet = await openDaySheet(allDayGroup("Monday, December 7"), copy.calendar.openTasks(1, 1), "Monday, December 7");
  const reads = datedReads().length;

  fireEvent.click(within(sheet).getByRole("checkbox", { name: "Stretch" }));

  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(410)}`, body: { day: { ...taskDay("2026-12-10"), repeat: "daily" }, state: "open" } }]));
  await waitFor(() => expect(datedReads().length).toBeGreaterThan(reads));
  await waitFor(() => expect(within(sheet).getByRole("checkbox", { name: "Stretch" }).getAttribute("aria-checked")).toBe("true"));
  expect(headTasks(allDayGroup("Thursday, December 10"), copy.calendar.openTasks(1, 0))).toBeDefined();
});

test("unticking the held row of a repeating Task puts it back on the day it had, open", async () => {
  setup({ tasks: [taskRecord(410, "Stretch", { ...taskDay("2026-12-07"), repeat: "daily" })] });
  await openCalendar();
  const sheet = await openDaySheet(allDayGroup("Monday, December 7"), copy.calendar.openTasks(1, 1), "Monday, December 7");
  const box = () => within(sheet).getByRole("checkbox", { name: "Stretch" });

  fireEvent.click(box());
  await waitFor(() => expect(patches()).toHaveLength(1));
  await waitFor(() => expect(box().getAttribute("aria-checked")).toBe("true"));
  fireEvent.click(box());

  await waitFor(() => expect(patches()[1]).toEqual({ method: "PATCH", url: `/api/entities/tasks/${testId(410)}`, body: { day: { ...taskDay("2026-12-07"), repeat: "daily" }, state: "open" } }));
});

test("in Week a day's date opens that day in Day view", async () => {
  await openCalendar();
  await screen.findByRole("button", { name: blockName("Outreach") });

  fireEvent.click(screen.getByRole("button", { name: "Thursday, December 10" }));
  await waitFor(() => expect(new URLSearchParams(window.location.search).get("view")).toBe("day"));
  expect(new URLSearchParams(window.location.search).get("day")).toBe("2026-12-10");
  expect(await screen.findByRole("region", { name: "Thursday, December 10" })).toBeDefined();
});

const dayCount = (group: HTMLElement) => group.querySelector<HTMLElement>("[data-slot=calendar-day-count]");
const onPhone = async (run: () => Promise<void>) => {
  const width = window.innerWidth;
  window.innerWidth = 360;
  try {
    await run();
  } finally {
    window.innerWidth = width;
  }
};

test("on a phone Week each day shows one count of its open Tasks and other all-day items, with no names and nothing folded", async () => {
  setup({ tasks: someTasks(), contacts: fiveFollowUps() });
  await onPhone(async () => {
    await openAddress("/calendar?view=week");
    await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });

    const chip = await within(today()).findByRole("button", { name: copy.calendar.openTasks(2, 0) });
    expect(chip.dataset.tone).toBe("open");
    expect(chip.textContent).toBe("2");
    const tuesday = within(allDayGroup("Tuesday, December 8")).getByRole("button", { name: `${copy.calendar.openTasks(1, 1)}, ${copy.calendar.allDayItems(1)}` });
    expect(tuesday.dataset.tone).toBe("overdue");
    expect(within(allDayGroup("Friday, December 11")).getByRole("button", { name: copy.calendar.allDayItems(5) }).textContent).toBe("5");
    expect(within(allDayGroup("Monday, December 7")).getByRole("button", { name: copy.calendar.doneTasks(1) }).dataset.tone).toBe("done");
    expect(dayCount(allDayGroup("Thursday, December 10"))).toBeNull();
    expect(screen.queryByRole("button", { name: followUpName })).toBeNull();
    expect(screen.queryByRole("checkbox")).toBeNull();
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

test("on a phone with Tasks hidden the count is of the other items and its sheet has no Add Task", async () => {
  setup({ tasks: someTasks() });
  localStorage.setItem("calendarHidden", JSON.stringify(["day"]));
  await onPhone(async () => {
    await openAddress("/calendar?view=week");
    await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });

    const chip = await within(allDayGroup("Tuesday, December 8")).findByRole("button", { name: copy.calendar.allDayItems(1) });
    expect(dayCount(today())).toBeNull();
    fireEvent.click(chip);
    const sheet = await screen.findByRole("dialog", { name: "Tuesday, December 8" });
    expect(within(sheet).queryByRole("textbox")).toBeNull();
    expect(within(sheet).getByRole("link", { name: /Northpeak/ })).toBeDefined();
  });
});

test("on a phone Week a day's date opens that day in Day view", async () => {
  await onPhone(async () => {
    await openAddress("/calendar?view=week");
    await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });

    fireEvent.click(screen.getByRole("button", { name: "Thursday, December 10" }));
    await waitFor(() => expect(new URLSearchParams(window.location.search).get("view")).toBe("day"));
    expect(new URLSearchParams(window.location.search).get("day")).toBe("2026-12-10");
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

test("in a week before today an open Task counts on its own day, overdue, and one added to a day there stays", async () => {
  setup({ tasks: [taskRecord(440, "Missed", taskDay("2026-12-02"))] });
  await openCalendar("/calendar?day=2026-12-02");
  const wednesday = () => allDayGroup("Wednesday, December 2");
  const sheet = await openDaySheet(wednesday(), copy.calendar.openTasks(1, 1), "Wednesday, December 2");

  addIn(sheet, "Late too");
  await waitFor(() => expect(posts()).toHaveLength(1));
  expect(posts()[0]?.body).toMatchObject({ title: "Late too", day: { at: "2026-12-02T00:00:00.000Z", timed: false } });
  expect(await within(wednesday()).findByRole("button", { name: copy.calendar.openTasks(2, 2) })).toBeDefined();
});

const onWide = async (run: () => Promise<void>) => {
  const width = window.innerWidth;
  window.innerWidth = 1440;
  try {
    await run();
  } finally {
    window.innerWidth = width;
  }
};
const dayPanel = (name: string) => screen.getByRole("complementary", { name });
const panelTitles = (panel: HTMLElement) => [...panel.querySelectorAll("[data-slot=linked-row-title]")].map((title) => title.textContent);
const linkedOf = (surface: HTMLElement, title: string) =>
  within(surface)
    .getByRole("link", { name: new RegExp(`^${title}`) })
    .querySelector("[data-slot=task-linked]")
    ?.getAttribute("title") ?? null;

test("in Day view a day panel names the day, counts its Blocks and lists its Tasks with their first Link and how many more; Week below xl and phones have none", async () => {
  const dana = testRecord(450, { ...emptyEntityValues(contactType), name: "Dana" });
  setup({
    contacts: [dana],
    tasks: [
      taskRecord(451, "Apply", taskDay("2026-12-09")),
      testRecord(452, {
        ...emptyEntityValues(taskType),
        title: "Prep call",
        day: taskDay("2026-12-09", 15),
        state: "open",
        links: [
          { type: "applications", id: application.id },
          { type: "contacts", id: dana.id },
        ],
      }),
      testRecord(453, { ...emptyEntityValues(taskType), title: "Thank Dana", day: taskDay("2026-12-09"), state: "open", links: [{ type: "contacts", id: dana.id }] }),
      taskRecord(454, "Other day", taskDay("2026-12-10")),
    ],
  });
  await openCalendar("/calendar?view=day");
  const panel = () => dayPanel("Wednesday, Dec 9");
  await waitFor(() => expect(panelTitles(panel()).toSorted()).toEqual(["Apply", "Prep call", "Thank Dana"]));
  expect(within(panel()).getByText(copy.calendar.blockCount(1))).toBeDefined();
  expect(linkedOf(panel(), "Prep call")).toBe(copy.calendar.linked("Northpeak", 1));
  expect(linkedOf(panel(), "Thank Dana")).toBe("Dana");
  expect(linkedOf(panel(), "Apply")).toBeNull();
  expect(within(panel()).queryByText(copy.calendar.addHint)).toBeNull();
  cleanup();

  await openCalendar("/calendar?view=week");
  await screen.findByRole("button", { name: blockName("Outreach") });
  expect(screen.queryByRole("complementary")).toBeNull();
  cleanup();

  await onPhone(async () => {
    await openAddress("/calendar?view=day");
    await screen.findByRole("button", { name: blockName("Interview Prep") });
    expect(screen.queryByRole("complementary")).toBeNull();
  });
});

const tabNames = (panel: HTMLElement) =>
  within(panel)
    .getAllByRole("tab")
    .map((tab) => `${tab.getAttribute("aria-label")}${tab.getAttribute("aria-selected") === "true" ? " (picked)" : ""}`);

test("from xl Week has the same panel: the week's Blocks counted and a strip of its seven days in order with their open Tasks counted, today picked with its Tasks below; picking a day shows its own, and a day's Tasks count in the head picks it there", async () => {
  setup({ tasks: someTasks() });
  await onWide(async () => {
    await openCalendar("/calendar?view=week");
    const panel = () => dayPanel(copy.calendar.weekOf("Dec 7"));
    await waitFor(() => expect(within(panel()).getByText(copy.calendar.blockCount(2))).toBeDefined());
    await waitFor(() =>
      expect(tabNames(panel())).toEqual([
        "Monday, December 7",
        `Tuesday, December 8, ${copy.calendar.openTasks(1, 1)}`,
        `${todayName}, ${copy.calendar.openTasks(2, 0)} (picked)`,
        "Thursday, December 10",
        "Friday, December 11",
        "Saturday, December 12",
        "Sunday, December 13",
      ]),
    );
    expect(within(panel()).getByRole("tabpanel", { name: `${todayName}, ${copy.calendar.openTasks(2, 0)}` })).toBeDefined();
    expect(panelTitles(panel())).toEqual(["Tidy", "Write back"]);
    expect(within(panel()).getAllByRole("textbox", { name: copy.records.tasks.add })).toHaveLength(1);

    fireEvent.mouseDown(within(panel()).getByRole("tab", { name: /^Tuesday/ }));
    await waitFor(() => expect(panelTitles(panel())).toEqual(["Late reply"]));
    expect(within(panel()).getByText("Late reply").className).toContain("text-overdue");

    fireEvent.click(headTasks(allDayGroup("Monday, December 7"), copy.calendar.doneTasks(1)));
    await waitFor(() => expect(panelTitles(panel())).toEqual(["Filed"]));
    expect(within(panel()).getByRole("tab", { name: "Monday, December 7" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextWeek }));
    await waitFor(() =>
      expect(
        within(dayPanel(copy.calendar.weekOf("Dec 14")))
          .getByRole("tab", { name: "Monday, December 14" })
          .getAttribute("aria-selected"),
      ).toBe("true"),
    );

    fireEvent.click(await screen.findByRole("button", { name: blockName("Side Project") }));
    await waitFor(() => expect(screen.queryByRole("complementary", { hidden: true })).toBeNull());
    expect((await screen.findByRole("dialog", { name: "Side Project" })).dataset.slot).toBe("side-panel");
  });
});

const goalLines = (panel: HTMLElement) =>
  [...panel.querySelectorAll("[data-slot=goal-row]")].map((line) => `${line.querySelector(".truncate")?.textContent} ${line.querySelector(".sr-only")?.textContent}`);
const gym: HandGoal = { id: "gym", name: "Gym", number: 3, on: true };

test("the panel shows the week's Goals that are on, with a link to them in the Planner and + and − on hand ones only in this week; other weeks count theirs with none, and with no Goal on there is no Goals section", async () => {
  setup({}, [gym, { id: "read", name: "Read", number: 2, on: false }]);
  goals.week.counts.applied = 4;
  goals.ticks.push({ goalId: "gym", day: "2026-12-01" });
  await onWide(async () => {
    await openCalendar("/calendar?view=week");
    const panel = () => dayPanel(copy.calendar.weekOf("Dec 7"));
    await waitFor(() =>
      expect(goalLines(panel())).toEqual([
        `${copy.goals.applied} ${copy.goals.of(4, 10)}`,
        `${copy.goals.messagesSent} ${copy.goals.of(0, 20)}`,
        `${copy.goals.tasksDone} ${copy.goals.of(0, 10)}`,
        `Gym ${copy.goals.of(0, 3)}`,
      ]),
    );
    expect(within(panel()).queryByRole("button", { name: copy.goals.more(copy.goals.applied) })).toBeNull();
    expect(within(panel()).getByRole("link", { name: copy.goals.open }).getAttribute("href")).toBe("/planner?show=goals");
    expect(
      within(panel())
        .getByRole("link", { name: copy.dashboard.kinds.tasks.open(taskType.labels.title.many) })
        .getAttribute("href"),
    ).toBe("/tasks");
    expect(
      within(panel())
        .getByRole("button", { name: copy.goals.fewer("Gym") })
        .getAttribute("aria-disabled"),
    ).toBe("true");

    fireEvent.click(within(panel()).getByRole("button", { name: copy.goals.more("Gym") }));
    await waitFor(() => expect(goals.writes).toEqual([{ method: "POST", url: "/api/goals/gym/ticks", body: undefined }]));
    await waitFor(() => expect(goalLines(panel())).toContain(`Gym ${copy.goals.of(1, 3)}`));

    fireEvent.click(screen.getByRole("button", { name: copy.calendar.previousWeek }));
    const before = () => dayPanel(copy.calendar.weekOf("Nov 30"));
    await waitFor(() => expect(goalLines(before())).toContain(`Gym ${copy.goals.of(1, 3)}`));
    expect(within(before()).queryByRole("button", { name: copy.goals.more("Gym") })).toBeNull();
  });
  cleanup();

  setup();
  settings.appliedGoalOn = false;
  settings.messagesSentGoalOn = false;
  settings.tasksDoneGoalOn = false;
  await openCalendar("/calendar?view=day");
  await waitFor(() => expect(within(dayPanel("Wednesday, Dec 9")).getByText(copy.calendar.blockCount(1))).toBeDefined());
  await act(async () => {});
  expect(within(dayPanel("Wednesday, Dec 9")).queryByRole("heading", { name: copy.goals.title })).toBeNull();
});

test("on a phone Show has Goals This Week, which opens this week's Goals with + and − on hand ones, also from a day in another week, and Back returns to Show", async () => {
  setup({}, [gym]);
  goals.week.counts.applied = 4;
  await onPhone(async () => {
    await openAddress("/calendar?day=2026-12-16");
    await screen.findByRole("region", { name: "Wednesday, December 16" });

    fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: copy.goals.thisWeek }));
    const sheet = await screen.findByRole("dialog", { name: copy.goals.thisWeek });
    await waitFor(() => expect(goalLines(sheet)).toContain(`${copy.goals.applied} ${copy.goals.of(4, 10)}`));
    expect(goalLines(sheet)).toContain(`Gym ${copy.goals.of(0, 3)}`);
    expect(within(sheet).queryByRole("button", { name: copy.goals.more(copy.goals.applied) })).toBeNull();

    fireEvent.click(within(sheet).getByRole("button", { name: copy.goals.more("Gym") }));
    await waitFor(() => expect(goals.writes).toEqual([{ method: "POST", url: "/api/goals/gym/ticks", body: undefined }]));
    await waitFor(() => expect(goalLines(sheet)).toContain(`Gym ${copy.goals.of(1, 3)}`));

    fireEvent.click(within(sheet).getByRole("button", { name: copy.common.back }));
    expect(await within(await screen.findByRole("dialog", { name: copy.calendar.show })).findByRole("radiogroup", { name: copy.calendar.view })).toBeDefined();
  });
});

test("a day with no Blocks says how to add one, and Add Task in the day panel fills that day", async () => {
  await openCalendar("/calendar?view=day&day=2026-12-10");
  const panel = () => dayPanel("Thursday, Dec 10");
  expect(await within(panel()).findByText(copy.calendar.addHint)).toBeDefined();
  expect(within(panel()).getByText(copy.calendar.blockCount(0))).toBeDefined();

  const box = within(panel()).getByRole("textbox", { name: copy.records.tasks.add });
  fireEvent.change(box, { target: { value: "Plan the week" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(posts()).toHaveLength(1));
  expect(posts()[0]?.body).toMatchObject({ title: "Plan the week", day: { at: "2026-12-10T00:00:00.000Z", timed: false } });
  await waitFor(() => expect(panelTitles(panel())).toEqual(["Plan the week"]));
});

test("a Task added in the day panel shows as waiting under the box until the day is read again, so the typed title never just vanishes", async () => {
  await openCalendar("/calendar?view=day&day=2026-12-10");
  const panel = () => dayPanel("Thursday, Dec 10");
  const box = await within(panel()).findByRole("textbox", { name: copy.records.tasks.add });
  const rest = globalThis.fetch;
  const read = hold();
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/dated?") && posts().length > 0) await read.promise;
    return rest(url, init);
  });

  fireEvent.change(box, { target: { value: "Plan the week" } });
  fireEvent.keyDown(box, { key: "Enter" });
  expect((box as HTMLTextAreaElement).value).toBe("");
  await waitFor(() => expect(posts()).toHaveLength(1));
  await act(async () => {});
  expect(within(panel()).getByText("Plan the week").closest("[data-slot=pending-task]")).not.toBeNull();
  expect(panelTitles(panel())).toEqual([]);

  act(() => read.release());
  await waitFor(() => expect(panelTitles(panel())).toEqual(["Plan the week"]));
  await waitFor(() => expect(panel().querySelector("[data-slot=pending-task]")).toBeNull());
});

test("in Day view the head is one row that opens the day's sheet, as on a phone, and a tick in the day panel counts it down at once", async () => {
  setup({ tasks: someTasks() });
  const held = hold();
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") await held.promise;
    return rest(url, init);
  });
  await openCalendar("/calendar?view=day");
  const summary = (open: number) => within(today()).getByRole("button", { name: `${todayName}, ${copy.calendar.openTasks(open, 0)}` });
  await waitFor(() => summary(2));
  expect(within(today()).queryByRole("checkbox")).toBeNull();

  fireEvent.click(within(dayPanel("Wednesday, Dec 9")).getByRole("checkbox", { name: "Tidy" }));
  await waitFor(() => summary(1));
  await act(async () => held.release());
  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(404)}`, body: { state: "done" } }]));

  fireEvent.click(summary(1));
  expect(await screen.findByRole("dialog", { name: todayName })).toBeDefined();
});

test("the day panel follows the pager to the next day, and hiding Tasks in Show takes its Tasks off", async () => {
  setup({ tasks: [...someTasks(), taskRecord(420, "Tomorrow one", taskDay("2026-12-10"))] });
  await openCalendar("/calendar?view=day");
  await waitFor(() => expect(panelTitles(dayPanel("Wednesday, Dec 9"))).toEqual(["Tidy", "Write back"]));

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextDay }));
  await waitFor(() => expect(panelTitles(dayPanel("Thursday, Dec 10"))).toEqual(["Tomorrow one"]));

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
  fireEvent.click(await screen.findByRole("checkbox", { name: copy.terms.task.title.many }));
  await waitFor(() => expect(within(dayPanel("Thursday, Dec 10")).queryByRole("heading", { name: copy.terms.task.title.many })).toBeNull());
  expect(
    within(dayPanel("Thursday, Dec 10"))
      .getAllByRole("link")
      .map((link) => link.getAttribute("href")),
  ).toEqual(["/planner?show=goals"]);
});

test("the day panel steps aside while a Block's panel is open and comes back when it closes", async () => {
  await onWide(async () => {
    await openCalendar("/calendar?view=day");
    expect(await screen.findByRole("complementary", { name: "Wednesday, Dec 9" })).toBeDefined();

    fireEvent.click(await screen.findByRole("button", { name: blockName("Interview Prep") }));
    await waitFor(() => expect(address()).toBe(`/calendar?view=day&block=${prep.id}`));
    await waitFor(() => expect(screen.queryByRole("complementary", { hidden: true })).toBeNull());

    act(() => window.history.back());
    await waitFor(() => expect(address()).toBe("/calendar?view=day"));
    expect(await screen.findByRole("complementary", { name: "Wednesday, Dec 9" })).toBeDefined();
  });
});
