import { blockValues, contactType, copy, emptyEntityValues } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { hold, openAddress } from "../entities/entity-pages-fixtures";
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

test("Previous Month, Next Month and Today step by month, with the year once it is not this year", async () => {
  await openCalendar("/calendar?view=month&day=2027-01-31");
  expect(await screen.findByRole("region", { name: "January 2027" })).toBeDefined();
  expect(headerDates()).toBe("January 2027");

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextMonth }));
  await waitFor(() => expect(searchOf()).toEqual({ view: "month", day: "2027-02-28" }));
  expect(await screen.findByRole("region", { name: "February 2027" })).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.previousMonth }));
  await waitFor(() => expect(searchOf()).toEqual({ view: "month", day: "2027-01-28" }));

  fireEvent.click(screen.getByRole("button", { name: copy.common.when.today }));
  await waitFor(() => expect(address()).toBe("/calendar?view=month"));
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();
  expect(headerDates()).toBe(december);
});

test("a cell lists untimed items first, then by time; Routine Blocks stay out and Show says where they are; a group hidden in Show goes with no new read", async () => {
  const deepWork = testRecord(95, { name: "Deep Work", color: null, routine: true, ...blockValues({ start: at("2026-12-08", 7), end: at("2026-12-08", 8) }) });
  const late = testRecord(96, { name: "Late Call", color: null, ...blockValues({ start: at("2026-12-08", 18), end: at("2026-12-08", 19) }) });
  const early = testRecord(97, { name: "Early Call", color: null, ...blockValues({ start: at("2026-12-08", 9), end: at("2026-12-08", 10) }) });
  setup({ blocks: [outreach, deepWork, late, early] });
  await openCalendar("/calendar?view=month");

  const tuesday = within(cell("Tuesday, December 8"));
  await tuesday.findByRole("button", { name: blockName("Late Call") });
  const chips = [...cell("Tuesday, December 8").querySelectorAll<HTMLElement>("[data-slot=calendar-chip]")].map((chip) => chip.getAttribute("aria-label") ?? "");
  expect(chips).toHaveLength(3);
  expect(chips[0]).toMatch(followUpName);
  expect(chips.slice(1)).toEqual([expect.stringMatching(blockName("Early Call")), expect.stringMatching(blockName("Late Call"))]);
  expect(tuesday.queryByRole("button", { name: blockName("Deep Work") })).toBeNull();
  await waitFor(() => expect(datedReads()).toHaveLength(14));

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
  expect(await screen.findByText(copy.calendar.routineInMonth)).toBeDefined();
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
