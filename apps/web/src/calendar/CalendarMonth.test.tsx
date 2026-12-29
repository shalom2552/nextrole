import { blockType, blockValues, changeToast, contactType, copy, emptyEntityValues, formatClock, reminderOf } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { api, hold, openAddress, toastOf } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { address, application, at, blockName, calendarPageHooks, datedReads, onPhone, openCalendar, outreach, prep, setup, zone } from "./calendar-page-fixtures";

calendarPageHooks();

const december = "December";
const cell = (name: string) => screen.getByRole("group", { name });
const searchOf = () => Object.fromEntries(new URLSearchParams(window.location.search));
const headerDates = () => document.querySelector("header p")?.textContent;
const viewSwitch = () => screen.getByRole("radiogroup", { name: copy.calendar.view });
const followUpName = new RegExp(`Northpeak.*, ${copy.terms.followUp.title.one}, ${copy.calendar.allDay}$`);
const followUps = (day: string, names: readonly string[]) =>
  names.map((name, index) => testRecord(300 + index, { ...emptyEntityValues(contactType), name, followUp: { at: at(day, 0), timed: false, note: null } }));

const restores: (() => void)[] = [];

afterEach(() => {
  for (const restore of restores.splice(0)) restore();
});

function fitRows(rows: number) {
  const pitch = 18;
  const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      return this.dataset.slot === "calendar-month-items" ? rows * pitch : (height?.get?.call(this) ?? 0);
    },
  });
  document.documentElement.style.setProperty("--calendar-month-pitch", `${pitch}px`);
  restores.push(() => {
    if (height) Object.defineProperty(HTMLElement.prototype, "clientHeight", height);
    document.documentElement.style.removeProperty("--calendar-month-pitch");
  });
}

test("Month sits in the switch after Week, stays in the address, and reads the weeks its grid covers that Week has not read, each a week, then its neighbours", async () => {
  await openCalendar("/calendar?day=2026-12-10");
  await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") });
  await waitFor(() => expect(datedReads()).toHaveLength(3));
  expect(
    within(viewSwitch())
      .getAllByRole("radio")
      .map((radio) => radio.textContent),
  ).toEqual([copy.calendar.dayView, copy.calendar.weekView, copy.calendar.monthView, copy.calendar.listView]);

  fireEvent.click(within(viewSwitch()).getByRole("radio", { name: copy.calendar.monthView }));
  await waitFor(() => expect(address()).toBe("/calendar?day=2026-12-10&view=month"));
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();
  expect(await within(cell("Monday, December 7")).findByRole("button", { name: blockName("Outreach") })).toBeDefined();
  expect(within(cell("Tuesday, December 15")).getByRole("button", { name: blockName("Side Project") })).toBeDefined();
  expect(headerDates()).toBe(december);

  await waitFor(() => expect(datedReads().length).toBeGreaterThan(5));
  expect(datedReads().slice(3, 5)).toEqual([
    { from: "2026-12-21", to: "2026-12-27", timeZone: zone, weekStart: "monday" },
    { from: "2026-12-28", to: "2027-01-03", timeZone: zone, weekStart: "monday" },
  ]);
  await waitFor(() =>
    expect(
      datedReads()
        .map(({ from }) => from)
        .slice(5),
    ).toEqual(["2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2027-01-04", "2027-01-11", "2027-01-18", "2027-01-25"]),
  );
  expect(screen.getAllByRole("group").filter((group) => group.dataset.slot === "calendar-month-cell")).toHaveLength(35);
});

test("Previous Month, Next Month and Today step by month to its 1st, with the year once it is not this year", async () => {
  await openCalendar("/calendar?view=month&day=2027-01-31");
  expect(await screen.findByRole("region", { name: "January 2027" })).toBeDefined();
  expect(headerDates()).toBe("January 2027");

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextMonth }));
  await waitFor(() => expect(searchOf()).toEqual({ view: "month", day: "2027-02-01" }));
  expect(await screen.findByRole("region", { name: "February 2027" })).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.previousMonth }));
  await waitFor(() => expect(searchOf()).toEqual({ view: "month", day: "2027-01-01" }));

  fireEvent.click(screen.getByRole("button", { name: copy.common.when.today }));
  await waitFor(() => expect(address()).toBe("/calendar?view=month"));
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();
  expect(headerDates()).toBe(december);
});

test("a cell lists timed items first, by time, then untimed ones; Routine Blocks stay out and Show says where they are; a group hidden in Show goes with no new read", async () => {
  const deepWork = testRecord(95, { name: "Deep Work", color: null, routine: true, ...blockValues({ start: at("2026-12-08", 7), end: at("2026-12-08", 8) }) });
  const late = testRecord(96, { name: "Late Call", color: null, ...blockValues({ start: at("2026-12-08", 18), end: at("2026-12-08", 19) }) });
  const early = testRecord(97, { name: "Early Call", color: null, ...blockValues({ start: at("2026-12-08", 9), end: at("2026-12-08", 10) }) });
  setup({ blocks: [outreach, deepWork, late, early] });
  await openCalendar("/calendar?view=month");

  const tuesday = within(cell("Tuesday, December 8"));
  await tuesday.findByRole("button", { name: blockName("Late Call") });
  const chips = [...cell("Tuesday, December 8").querySelectorAll<HTMLElement>("[data-slot=calendar-chip]")].map((chip) => chip.getAttribute("aria-label") ?? "");
  expect(chips).toHaveLength(3);
  expect(chips.slice(0, 2)).toEqual([expect.stringMatching(blockName("Early Call")), expect.stringMatching(blockName("Late Call"))]);
  expect(chips[2]).toMatch(followUpName);
  expect(tuesday.queryByRole("button", { name: blockName("Deep Work") })).toBeNull();
  await waitFor(() => expect(datedReads()).toHaveLength(14));

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
  expect(await screen.findByText(copy.calendar.leftOut(true, false) as string)).toBeDefined();
  fireEvent.click(await screen.findByRole("checkbox", { name: copy.terms.block.title.many }));
  await waitFor(() => expect(within(cell("Tuesday, December 8")).queryByRole("button", { name: blockName("Late Call"), hidden: true })).toBeNull());
  expect(datedReads()).toHaveLength(14);
});

test("a day's date and its +N more open that day in Day view, and Back comes back to the month", async () => {
  fitRows(3);
  setup({ contacts: followUps("2026-12-11", ["Alpha", "Bravo", "Charlie", "Delta", "Echo"]) });
  await openCalendar("/calendar?view=month");

  const friday = within(cell("Friday, December 11"));
  const more = await friday.findByRole("button", { name: copy.calendar.moreShown(3) });
  expect(friday.getAllByRole("button", { name: new RegExp(copy.terms.followUp.title.one) })).toHaveLength(2);

  fireEvent.click(more);
  await waitFor(() => expect(searchOf()).toEqual({ view: "day", day: "2026-12-11" }));
  expect(await screen.findByRole("region", { name: "Friday, December 11" })).toBeDefined();
  await waitFor(() => expect(document.activeElement?.getAttribute("data-day")).toBe("2026-12-11"));
  expect(document.activeElement?.closest("[data-slot=calendar]")).not.toBeNull();
  act(() => window.history.back());
  await waitFor(() => expect(searchOf()).toEqual({ view: "month" }));
  await waitFor(() => expect(document.activeElement?.textContent).toBe(copy.calendar.moreShown(3)));

  const date = () => within(screen.getByRole("group", { name: "Thursday, December 10" })).getByRole("button", { name: "Thursday, December 10" });
  fireEvent.click(date());
  await waitFor(() => expect(searchOf()).toEqual({ view: "day", day: "2026-12-10" }));
  act(() => window.history.back());
  await waitFor(() => expect(document.activeElement).toBe(date()));
});

test("a chip opens an item's page and Back puts focus on the chip; a Block's chip opens its panel", async () => {
  await openCalendar("/calendar?view=month");
  fireEvent.click(await screen.findByRole("button", { name: followUpName }));
  await waitFor(() => expect(address()).toBe(`/applications/${application.id}`));
  act(() => window.history.back());
  await waitFor(() => expect(address()).toBe("/calendar?view=month"));
  await waitFor(() => expect(document.activeElement).toBe(screen.getByRole("button", { name: followUpName })));

  fireEvent.click(within(cell(copy.calendar.todayName("Wednesday, December 9"))).getByRole("button", { name: blockName("Interview Prep") }));
  expect(await screen.findByRole("dialog", { name: "Interview Prep" })).toBeDefined();
  expect(searchOf()).toMatchObject({ view: "month", block: prep.id });
});

test("on a phone a cell shows dots and a count with no names, and a tap opens that day in Day view", async () => {
  await onPhone(async () => {
    await openAddress("/calendar?view=month");
    const monday = await screen.findByRole("button", { name: copy.calendar.dayItems("Monday, December 7", 1) });
    expect(monday.querySelectorAll("[data-slot=color-dot]")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: blockName("Outreach") })).toBeNull();

    fireEvent.click(monday);
    await waitFor(() => expect(searchOf()).toEqual({ view: "day", day: "2026-12-07" }));
    expect(await screen.findByRole("region", { name: "Monday, December 7" })).toBeDefined();
  });
});

test("while its weeks load the month draws its dates and says it is loading; a week that fails says so with Retry", async () => {
  const held = hold();
  const rest = globalThis.fetch;
  let refuse = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/dated?")) {
      await held.promise;
      if (refuse && url.includes("from=2026-12-14")) return Response.json({ message: "Nope." }, { status: 400 });
    }
    return rest(url, init);
  });
  await openCalendar("/calendar?view=month");

  const region = await screen.findByRole("region", { name: "December 2026" });
  expect(region.getAttribute("aria-busy")).toBe("true");
  expect(within(region).getByRole("status").textContent).toBe(copy.common.loadingLabel);
  expect(region.querySelectorAll("[data-slot=skeleton]").length).toBeGreaterThan(0);
  expect(cell("Monday, December 7")).toBeDefined();

  refuse = true;
  await act(async () => held.release());
  const alert = await screen.findByRole("alert");
  expect(within(alert).getByText(copy.calendar.monthLoadError)).toBeDefined();

  refuse = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  expect(await screen.findByRole("button", { name: blockName("Side Project") })).toBeDefined();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(region.getAttribute("aria-busy")).toBe("false");
});

const thursday = "Thursday, December 10";
const addTo = (name: string) => within(cell(name)).getByRole("button", { name: copy.calendar.addOn(name) });

test("a cell's Add menu drafts a Block on that day, or opens the day's sheet to add a Task; no Task action with Tasks hidden", async () => {
  await openCalendar("/calendar?view=month");
  await screen.findByRole("button", { name: blockName("Outreach") });

  fireEvent.click(addTo(thursday));
  fireEvent.click(await screen.findByRole("menuitem", { name: copy.records.page.new(copy.terms.block) }));
  const draft = await screen.findByRole("dialog", { name: copy.records.page.new(copy.terms.block) });
  expect((screen.getByLabelText(copy.common.date) as HTMLInputElement).value).toBe("2026-12-10");
  fireEvent.click(within(draft).getByRole("button", { name: copy.common.close }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: copy.records.page.new(copy.terms.block) })).toBeNull());

  fireEvent.click(addTo(thursday));
  fireEvent.click(await screen.findByRole("menuitem", { name: copy.records.tasks.add }));
  const sheet = await screen.findByRole("dialog", { name: thursday });
  await waitFor(() => expect(document.activeElement).toBe(within(sheet).getByRole("textbox", { name: copy.records.tasks.add })));
  expect(within(sheet).getByRole("heading", { name: thursday })).toBeDefined();
  fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: thursday })).toBeNull());

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
  fireEvent.click(await screen.findByRole("checkbox", { name: copy.terms.task.title.many }));
  fireEvent.keyDown(document.activeElement as HTMLElement, { key: "Escape" });
  fireEvent.click(addTo(thursday));
  await screen.findByRole("menuitem", { name: copy.records.page.new(copy.terms.block) });
  expect(screen.queryByRole("menuitem", { name: copy.records.tasks.add })).toBeNull();
});

function aimAt(target: () => HTMLElement) {
  const before = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => target() });
  restores.push(() => {
    if (before) Object.defineProperty(document, "elementFromPoint", before);
    else Reflect.deleteProperty(document, "elementFromPoint");
  });
}

function lift(chip: HTMLElement, pointerType = "mouse") {
  fireEvent.pointerDown(chip, { pointerId: 1, pointerType, isPrimary: true, button: 0, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(window, { pointerId: 1, pointerType, clientX: 300, clientY: 40 });
}

const drop = () => fireEvent.pointerUp(window, { pointerId: 1, clientX: 300, clientY: 40 });
const blockPatches = () => api.writes.filter((write) => write.method === "PATCH" && write.url.startsWith(`/api/entities/${blockType.slug}/`));
const said = () => document.querySelector("[data-slot=calendar][data-month] [aria-live]")?.textContent;

test("a drag of a Block chip to another day keeps its time and says it moved with Undo; a repeating Block's day asks the scope; Escape puts it back", async () => {
  const weekly = reminderOf({ at: at("2026-11-30", 15), timed: true }, "weekly", { days: [1] });
  const calls = testRecord(85, { ...emptyEntityValues(blockType), name: "Calls", color: null, ...blockValues({ start: at("2026-11-30", 15), end: at("2026-11-30", 16) }, weekly) });
  setup({ blocks: [outreach, calls] });
  await openCalendar("/calendar?view=month");
  aimAt(() => cell(thursday));
  const chipOf = (title: string) => within(cell("Monday, December 7")).getByRole("button", { name: blockName(title) });
  await waitFor(() => chipOf("Calls"));

  lift(chipOf("Outreach"));
  expect(cell(thursday).dataset.drop).toBe("");
  expect(chipOf("Outreach").dataset.dragged).toBe("");
  fireEvent.keyDown(window, { key: "Escape" });
  drop();
  expect(cell(thursday).dataset.drop).toBeUndefined();
  expect(chipOf("Outreach").dataset.dragged).toBeUndefined();
  expect(said()).toBe(copy.calendar.putBack("Outreach"));
  expect(blockPatches()).toEqual([]);

  lift(chipOf("Outreach"));
  drop();
  await waitFor(() => expect(blockPatches()).toEqual([{ method: "PATCH", url: `/api/entities/blocks/${outreach.id}`, body: blockValues({ start: at("2026-12-10", 9), end: at("2026-12-10", 10) }) }]));
  expect(said()).toBe(copy.calendar.movedTo("Outreach", thursday, copy.calendar.timeRange(formatClock(at("2026-12-10", 9), zone), formatClock(at("2026-12-10", 10), zone))));
  const toast = toastOf(await screen.findByText(changeToast({ kind: "moved", thing: copy.terms.block }) as string));
  expect(within(toast).getByRole("button", { name: copy.common.undo })).toBeDefined();
  await waitFor(() => expect(document.activeElement).toBe(within(cell(thursday)).getByRole("button", { name: blockName("Outreach") })));

  lift(chipOf("Calls"));
  drop();
  const asked = await screen.findByRole("alertdialog", { name: copy.calendar.repeatScope.moveTitle("Calls") });
  fireEvent.click(within(asked).getByRole("button", { name: copy.calendar.repeatScope.day }));
  await waitFor(() =>
    expect(blockPatches().at(-1)).toEqual({
      method: "PATCH",
      url: `/api/entities/blocks/${calls.id}/days/2026-12-07`,
      body: { scope: "day", values: blockValues({ start: at("2026-12-10", 15), end: at("2026-12-10", 16) }), timeZone: zone, weekStart: "monday" },
    }),
  );
  await waitFor(() => expect(document.activeElement).toBe(within(cell(thursday)).getByRole("button", { name: blockName("Calls") })));
});

test("a touch on a chip opens it and drags nothing", async () => {
  await openCalendar("/calendar?view=month");
  aimAt(() => cell(thursday));
  const chip = await within(cell("Monday, December 7")).findByRole("button", { name: blockName("Outreach") });
  lift(chip, "touch");
  expect(cell(thursday).dataset.drop).toBeUndefined();
  expect(chip.dataset.dragged).toBeUndefined();
  fireEvent.pointerUp(window, { pointerId: 1, pointerType: "touch", clientX: 300, clientY: 40 });
  fireEvent.click(chip);
  expect(await screen.findByRole("dialog", { name: "Outreach" })).toBeDefined();
  expect(blockPatches()).toEqual([]);
});

test("Month to Day opens today when the month holds it, else the month's 1st", async () => {
  await openCalendar("/calendar?view=month&day=2026-12-20");
  await screen.findByRole("region", { name: "December 2026" });
  fireEvent.click(within(viewSwitch()).getByRole("radio", { name: copy.calendar.dayView }));
  await waitFor(() => expect(searchOf()).toEqual({ view: "day", day: "2026-12-09" }));

  fireEvent.click(within(viewSwitch()).getByRole("radio", { name: copy.calendar.monthView }));
  await screen.findByRole("region", { name: "December 2026" });
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextMonth }));
  await screen.findByRole("region", { name: "January 2027" });
  fireEvent.click(within(viewSwitch()).getByRole("radio", { name: copy.calendar.dayView }));
  await waitFor(() => expect(searchOf()).toEqual({ view: "day", day: "2027-01-01" }));
});

test("a drag of an overnight Block chip moves it by whole days and keeps its times", async () => {
  const night = testRecord(86, { ...emptyEntityValues(blockType), name: "Night Shift", color: null, ...blockValues({ start: at("2026-12-07", 22), end: at("2026-12-08", 1, 30) }) });
  setup({ blocks: [night] });
  await openCalendar("/calendar?view=month");
  aimAt(() => cell(thursday));
  lift(await within(cell("Monday, December 7")).findByRole("button", { name: blockName("Night Shift") }));
  drop();
  await waitFor(() => expect(blockPatches()).toEqual([{ method: "PATCH", url: `/api/entities/blocks/${night.id}`, body: blockValues({ start: at("2026-12-10", 22), end: at("2026-12-11", 1, 30) }) }]));
});

test("a faint day of the grid belongs to the month: a drop, a date edit or a new Block there stays on it, and the toolbar's New Block drafts on today, else the 1st", async () => {
  const newBlock = copy.records.page.new(copy.terms.block);
  const draftDay = () => (screen.getByLabelText(copy.common.date) as HTMLInputElement).value;
  const closeDraft = async () => {
    fireEvent.click(within(screen.getByRole("dialog", { name: newBlock })).getByRole("button", { name: copy.common.close }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: newBlock })).toBeNull());
  };
  const anyCell = (day: string) => document.querySelector<HTMLElement>(`[data-step="0"] [data-slot=calendar-month-cell][data-day="${day}"]`) as HTMLElement;
  const chipIn = (name: string) => within(anyCell(name)).findByRole("button", { name: blockName("Outreach"), hidden: true });
  await openCalendar("/calendar?view=month");
  aimAt(() => anyCell("2027-01-01"));
  lift(await within(cell("Monday, December 7")).findByRole("button", { name: blockName("Outreach") }));
  drop();
  await waitFor(() => expect(blockPatches()).toHaveLength(1));
  fireEvent.click(await chipIn("2027-01-01"));
  await screen.findByRole("dialog", { name: "Outreach" });
  const date = screen.getByLabelText(copy.common.date) as HTMLInputElement;
  act(() => date.focus());
  fireEvent.change(date, { target: { value: "2027-01-03" } });
  fireEvent.keyDown(date, { key: "Enter" });
  await waitFor(() => expect(blockPatches()).toHaveLength(2));
  expect(await chipIn("2027-01-03")).toBeDefined();
  expect(searchOf()).toMatchObject({ view: "month", block: outreach.id });
  expect(searchOf().day).toBeUndefined();
  expect(screen.getByRole("region", { name: "December 2026" })).toBeDefined();
  fireEvent.click(within(screen.getByRole("dialog", { name: "Outreach" })).getByRole("button", { name: copy.common.close }));
  await waitFor(() => expect(searchOf()).toEqual({ view: "month" }));

  fireEvent.click(addTo("Saturday, January 2"));
  fireEvent.click(await screen.findByRole("menuitem", { name: newBlock }));
  await screen.findByRole("dialog", { name: newBlock });
  expect(draftDay()).toBe("2027-01-02");
  expect(searchOf()).toEqual({ view: "month" });
  await closeDraft();

  fireEvent.click(screen.getByRole("button", { name: newBlock }));
  await screen.findByRole("dialog", { name: newBlock });
  expect(draftDay()).toBe("2026-12-09");
  await closeDraft();

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextMonth }));
  await screen.findByRole("region", { name: "January 2027" });
  fireEvent.click(screen.getByRole("button", { name: newBlock }));
  await screen.findByRole("dialog", { name: newBlock });
  expect(draftDay()).toBe("2027-01-01");
});

test("a month beside whose read a write cut off reads itself again once the write is saved", async () => {
  const january = testRecord(87, { ...emptyEntityValues(blockType), name: "January Plan", color: null, ...blockValues({ start: at("2027-01-13", 10), end: at("2027-01-13", 11) }) });
  const february = testRecord(88, { ...emptyEntityValues(blockType), name: "February Plan", color: null, ...blockValues({ start: at("2027-02-10", 10), end: at("2027-02-10", 11) }) });
  setup({ blocks: [outreach, january, february] });
  const held = hold();
  const rest = globalThis.fetch;
  let asked = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/dated?") && url.includes("from=2027-02-08") && !asked) {
      asked = true;
      await held.promise;
    }
    return rest(url, init);
  });
  await openCalendar("/calendar?view=month");
  await screen.findByRole("button", { name: blockName("Outreach") });

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextMonth }));
  const plan = await screen.findByRole("button", { name: blockName("January Plan") });
  await waitFor(() => expect(asked).toBe(true));
  plan.focus();
  fireEvent.keyDown(plan, { key: "Delete" });
  await waitFor(() => expect(api.writes.length).toBeGreaterThan(0));
  await act(async () => held.release());

  expect(await screen.findByRole("button", { name: blockName("February Plan"), hidden: true })).toBeDefined();
});

test("each month works out its own rows, so a six-week month beside a five-week one still shows its +N more", async () => {
  const pitch = 18;
  const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "clientHeight");
  Object.defineProperty(HTMLElement.prototype, "clientHeight", {
    configurable: true,
    get(this: HTMLElement) {
      if (this.dataset.slot !== "calendar-month-items") return height?.get?.call(this) ?? 0;
      const weeks = (this.closest("[data-step]")?.querySelectorAll("[data-slot=calendar-month-cell]").length ?? 0) / 7;
      return (weeks > 5 ? 2 : 3) * pitch;
    },
  });
  document.documentElement.style.setProperty("--calendar-month-pitch", `${pitch}px`);
  restores.push(() => {
    if (height) Object.defineProperty(HTMLElement.prototype, "clientHeight", height);
    document.documentElement.style.removeProperty("--calendar-month-pitch");
  });
  setup({ contacts: followUps("2027-05-12", ["Alpha", "Bravo", "Charlie", "Delta", "Echo"]) });
  await openCalendar("/calendar?view=month&day=2027-04-01");
  await screen.findByRole("region", { name: "April 2027" });

  const mayMore = () => within(screen.getByRole("group", { name: "Wednesday, May 12", hidden: true })).getByRole("button", { name: copy.calendar.moreShown(4), hidden: true });
  await waitFor(() => expect(mayMore()).toBeDefined());
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextMonth }));
  await screen.findByRole("region", { name: "May 2027" });
  await waitFor(() => expect(mayMore().closest("[inert]")).toBeNull());
});

test("a detached day of a Routine Block shows in Month while the Routine's other days stay out", async () => {
  const weekdays = reminderOf({ at: at("2026-11-30", 7), timed: true }, "weekly", { days: [1, 2, 3, 4, 5] });
  const routine = testRecord(95, {
    ...emptyEntityValues(blockType),
    name: "Deep Work",
    color: null,
    routine: true,
    ...blockValues({ start: at("2026-11-30", 7), end: at("2026-11-30", 8) }, weekdays),
  });
  setup({ blocks: [routine] });
  await api.fetch(`/api/entities/blocks/${routine.id}/days/2026-12-10`, {
    method: "PATCH",
    body: JSON.stringify({ scope: "day", values: { name: "Moved Work" }, timeZone: zone, weekStart: "monday" }),
  });
  await openCalendar("/calendar?view=month");

  expect(await within(cell(thursday)).findByRole("button", { name: blockName("Moved Work") })).toBeDefined();
  expect(screen.queryByRole("button", { name: blockName("Deep Work") })).toBeNull();
});

test("in a full cell the open item and a just-moved one always take a shown row, and the rest go to +N more", async () => {
  fitRows(3);
  const timed = (id: number, name: string, hour: number, day = "2026-12-10") =>
    testRecord(id, { ...emptyEntityValues(blockType), name, color: null, ...blockValues({ start: at(day, hour), end: at(day, hour + 1) }) });
  const noon = timed(124, "Noon", 12);
  const evening = timed(125, "Evening", 20, "2026-12-07");
  setup({ blocks: [timed(121, "Nine", 9), timed(122, "Ten", 10), timed(123, "Eleven", 11), noon, evening] });
  await openCalendar(`/calendar?view=month&block=${noon.id}`);
  const full = () => within(screen.getByRole("group", { name: thursday, hidden: true }));
  const shownNames = () =>
    full()
      .getAllByRole("button", { name: new RegExp(`, ${copy.terms.block.title.one}, `), hidden: true })
      .map((chip) => chip.getAttribute("aria-label")?.split(",")[0]);

  await waitFor(() => expect(shownNames()).toEqual(["Nine", "Noon"]));
  expect(full().getByRole("button", { name: copy.calendar.moreShown(2), hidden: true })).toBeDefined();
  fireEvent.click(within(screen.getByRole("dialog", { name: "Noon" })).getByRole("button", { name: copy.common.close }));
  await waitFor(() => expect(shownNames()).toEqual(["Nine", "Ten"]));

  aimAt(() => cell(thursday));
  lift(within(cell("Monday, December 7")).getByRole("button", { name: blockName("Evening") }));
  drop();
  await waitFor(() => expect(shownNames()).toEqual(["Nine", "Evening"]));
  expect(full().getByRole("button", { name: copy.calendar.moreShown(3), hidden: true })).toBeDefined();
});
