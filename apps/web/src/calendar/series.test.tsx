import { blockType, blockValues, changeToast, copy, type EntityRecord, emptyEntityValues, formatWeekdayOf, optionLists, reminderOf, settingDefaults, wallInstant } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserTimeZone } from "../api/client";
import { api, openAddress, resetPage, serve, toastOf, watchUndo } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";

const zone = browserTimeZone();
const at = (day: string, hour: number, minute = 0) => wallInstant(day, hour * 60 + minute, zone);
const weekdays = reminderOf({ at: at("2026-11-30", 9), timed: true }, "weekly", { days: [1, 2, 3, 4, 5] });
const outreach = testRecord(90, { ...emptyEntityValues(blockType), name: "Outreach", color: null, ...blockValues({ start: at("2026-11-30", 9), end: at("2026-11-30", 10) }, weekdays) });
const scope = copy.calendar.repeatScope;
const blockWrites = () => api.writes.filter((write) => write.url.startsWith(`/api/entities/${blockType.slug}`));
const address = () => `${window.location.pathname}${window.location.search}`;
const pieces = (title = "Outreach") => screen.getAllByRole("button", { name: new RegExp(`^${title}, ${copy.terms.block.title.one}, `), hidden: true }).filter((piece) => !piece.closest("[inert]"));
const pieceOn = (name: string, title = "Outreach") =>
  within(screen.getByRole("group", { name, hidden: true })).getByRole("button", { name: new RegExp(`^${title}, ${copy.terms.block.title.one}, `), hidden: true });
const dayPath = (day: string) => `/api/entities/blocks/${outreach.id}/days/${day}`;

function setup(blocks: EntityRecord[] = [outreach]) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  Object.assign(lists.settings, settingDefaults);
  serve({ records: { blocks: structuredClone(blocks) }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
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

async function openDay(day = "2026-12-10") {
  await openAddress(`/calendar?view=day&day=${day}`);
  const [piece] = await screen.findAllByRole("button", { name: /^Outreach, / });
  const grid = document.querySelector<HTMLElement>("[data-slot=calendar-grid]") as HTMLElement;
  vi.spyOn(grid, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 700, 2400));
  return piece as HTMLElement;
}

function drag(piece: HTMLElement, fromY: number, toY: number) {
  fireEvent.pointerDown(piece, { pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, clientX: 10, clientY: fromY });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: 10, clientY: toY });
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: toY });
}

const question = (title: string) => screen.findByRole("alertdialog", { name: title });

test("each day of a repeating Block is its own piece, named as one that repeats: choosing one chooses only it, with its day in the address", async () => {
  await openAddress("/calendar");
  await waitFor(() => expect(pieces()).toHaveLength(5));
  expect(pieceOn("Thursday, December 10").getAttribute("aria-label")).toMatch(/, repeats$/);

  fireEvent.click(pieceOn("Thursday, December 10"));

  await waitFor(() => expect(address()).toBe(`/calendar?block=${outreach.id}&on=2026-12-10`));
  expect(pieces().filter((piece) => piece.dataset.selected === "true")).toEqual([pieceOn("Thursday, December 10")]);
  await screen.findByRole("dialog", { name: "Outreach" });
  expect((screen.getByLabelText(copy.common.date) as HTMLInputElement).value).toBe("2026-12-10");
});

test("a daily Block over midnight draws the night before's end and the day's start in one day, each its own piece", async () => {
  const late = testRecord(91, {
    ...emptyEntityValues(blockType),
    name: "Late Reading",
    color: null,
    ...blockValues({ start: at("2026-12-01", 23), end: at("2026-12-02", 0, 30) }, reminderOf({ at: at("2026-12-01", 23), timed: true }, "daily")),
  });
  setup([late]);
  const errors = vi.spyOn(console, "error");
  await openAddress("/calendar");

  const day = await screen.findByRole("group", { name: "Thursday, December 10" });
  await waitFor(() => expect(within(day).getAllByRole("button", { name: /^Late Reading, / })).toHaveLength(2));
  expect(errors.mock.calls.flat().join(" ")).not.toContain("same key");
});

test("a drop of a repeating Block asks which days, and Cancel puts the piece back with nothing sent", async () => {
  const piece = await openDay();
  drag(piece, 910, 1110);

  const asked = await question(scope.moveTitle("Outreach"));
  fireEvent.click(within(asked).getByRole("button", { name: copy.common.cancel }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  await waitFor(() => expect(piece.hasAttribute("data-dragged")).toBe(false));
  expect((document.querySelector("[data-slot=calendar-ghost]") as HTMLElement).hidden).toBe(true);
  expect(blockWrites()).toEqual([]);
});

test("Only This Day moves that day alone in one write, and one Ctrl+Z asks for one undo", async () => {
  const piece = await openDay();
  drag(piece, 910, 1110);
  fireEvent.click(within(await question(scope.moveTitle("Outreach"))).getByRole("button", { name: scope.day }));

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      { method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "day", values: blockValues({ start: at("2026-12-10", 11), end: at("2026-12-10", 12) }), timeZone: zone, weekStart: "monday" } },
    ]),
  );
  await waitFor(() => expect(pieces()[0]?.getAttribute("aria-label")).toContain(copy.calendar.timeRange("11:00 AM", "12:00 PM")));
  expect(api.records.blocks?.find((record) => record.id === outreach.id)?.values.start).toEqual(outreach.values.start);

  const undo = vi.fn(async () => Response.json({ undone: { id: "change-1", label: "undone" } }));
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url === "/api/changes/undo-latest" ? undo() : rest(url, init)));
  fireEvent.keyDown(window, { key: "z", ctrlKey: true });
  await waitFor(() => expect(undo).toHaveBeenCalledTimes(1));
});

test.each([scope.day, scope.after])("a drop on one day of a repeating Block answered %s says it moved, with Undo, and Undo takes back that change by its id", async (answer) => {
  const piece = await openDay();
  const watched = watchUndo();
  drag(piece, 910, 1110);
  fireEvent.click(within(await question(scope.moveTitle("Outreach"))).getByRole("button", { name: answer }));

  const undo = await waitFor(() => {
    const found = screen
      .getAllByText(changeToast({ kind: "moved", thing: copy.terms.block }) as string)
      .map((text) => within(toastOf(text)).queryByRole("button", { name: copy.common.undo }))
      .find((button) => button !== null);
    if (!found) throw new Error("no toast with Undo");
    return found;
  });
  fireEvent.click(undo);
  await waitFor(() => expect(watched.undone).toEqual(watched.written));
  expect(watched.written).toHaveLength(1);
});

test("This Day and After moves the repeat from that day with the series' own rule, and says so with Undo", async () => {
  const piece = await openDay();
  drag(piece, 910, 1110);
  fireEvent.click(within(await question(scope.moveTitle("Outreach"))).getByRole("button", { name: scope.after }));

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      {
        method: "PATCH",
        url: dayPath("2026-12-10"),
        body: { scope: "after", values: blockValues({ start: at("2026-12-10", 11), end: at("2026-12-10", 12) }, weekdays), timeZone: zone, weekStart: "monday" },
      },
    ]),
  );
  const toast = toastOf(await screen.findByText(changeToast({ kind: "moved", thing: copy.terms.block }) as string));
  expect(within(toast).getByRole("button", { name: copy.common.undo })).toBeDefined();
});

test("All Days on a drop moves every day of the series with its own rule", async () => {
  const piece = await openDay();
  drag(piece, 910, 1110);
  fireEvent.click(within(await question(scope.moveTitle("Outreach"))).getByRole("button", { name: scope.all }));

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      {
        method: "PATCH",
        url: dayPath("2026-12-10"),
        body: { scope: "all", values: blockValues({ start: at("2026-12-10", 11), end: at("2026-12-10", 12) }, weekdays), timeZone: zone, weekStart: "monday" },
      },
    ]),
  );
  await waitFor(() => expect(pieces().every((each) => each.getAttribute("aria-label")?.includes(copy.calendar.timeRange("11:00 AM", "12:00 PM")))).toBe(true));
});

test("a drop on a past day asks Only This Day or All Days", async () => {
  const piece = await openDay("2026-12-08");
  drag(piece, 910, 1110);

  const asked = await question(scope.moveTitle("Outreach"));
  expect(within(asked).queryByRole("button", { name: scope.after })).toBeNull();
  fireEvent.click(within(asked).getByRole("button", { name: scope.day }));
  await waitFor(() =>
    expect(blockWrites()).toEqual([
      { method: "PATCH", url: dayPath("2026-12-08"), body: { scope: "day", values: blockValues({ start: at("2026-12-08", 11), end: at("2026-12-08", 12) }), timeZone: zone, weekStart: "monday" } },
    ]),
  );
});

test("Delete on a past day asks, deletes that day alone on Only This Day, and offers Undo", async () => {
  await openAddress("/calendar");
  await waitFor(() => expect(pieces()).toHaveLength(5));
  const monday = pieceOn("Monday, December 7");

  act(() => monday.focus());
  fireEvent.keyDown(monday, { key: "Delete" });
  fireEvent.click(within(await question(scope.deleteTitle("Outreach"))).getByRole("button", { name: scope.day }));

  await waitFor(() => expect(blockWrites()).toEqual([{ method: "DELETE", url: `${dayPath("2026-12-07")}?scope=day&timeZone=${encodeURIComponent(zone)}&weekStart=monday`, body: undefined }]));
  await waitFor(() => expect(pieces()).toHaveLength(4));
  expect(within(toastOf(await screen.findByText(changeToast({ kind: "deleted", thing: copy.terms.block }) as string))).getByRole("button", { name: copy.common.undo })).toBeDefined();
});

const appliesTo = () => screen.getByRole("combobox", { name: copy.records.blocks.appliesTo });

async function applyTo(name: string) {
  fireEvent.click(appliesTo());
  fireEvent.click(await screen.findByRole("option", { name }));
  await waitFor(() => expect(appliesTo().textContent).toContain(name));
}

test("Applies To reads Only This Day and offers the three answers on a coming day", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  await screen.findByRole("dialog", { name: "Outreach" });
  expect(appliesTo().textContent).toContain(scope.day);
  fireEvent.click(appliesTo());
  expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual([scope.day, scope.after, scope.all]);
});

test("Applies To on a past day offers Only This Day and All Days", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-08`);
  await screen.findByRole("dialog", { name: "Outreach" });
  fireEvent.click(appliesTo());
  expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual([scope.day, scope.all]);
});

test("Delete in the panel uses Applies To with no question: This Day and After takes that day and the rest away at once", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  await screen.findByRole("dialog", { name: "Outreach" });
  await waitFor(() => expect(pieces()).toHaveLength(5));

  await applyTo(scope.after);
  fireEvent.click(screen.getByRole("button", { name: copy.records.delete.action(copy.terms.block) }));

  await waitFor(() => expect(pieces()).toHaveLength(3));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(address()).toBe("/calendar");
  await waitFor(() => expect(blockWrites()).toEqual([{ method: "DELETE", url: `${dayPath("2026-12-10")}?scope=after&timeZone=${encodeURIComponent(zone)}&weekStart=monday`, body: undefined }]));
});

test("a rename in the panel of one day renames that day alone, with no question", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  const panel = await screen.findByRole("dialog", { name: "Outreach" });
  const name = within(panel).getByRole("textbox", { name: copy.records.blocks.name });

  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Calls" } });
  fireEvent.keyDown(name, { key: "Enter" });

  await waitFor(() => expect(blockWrites()).toEqual([{ method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "day", values: { name: "Calls" }, timeZone: zone, weekStart: "monday" } }]));
  expect(screen.queryByRole("alertdialog")).toBeNull();
  expect(await screen.findByRole("button", { name: /^Calls, /, hidden: true })).toBeDefined();
  expect(pieceOn("Friday, December 11")).toBeDefined();
  expect(address()).toBe(`/calendar?block=${outreach.id}&on=2026-12-10`);
});

test("All Days in the panel gives every day the new name, and the choice stays for the next edit", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  await screen.findByRole("dialog", { name: "Outreach" });
  await applyTo(scope.all);
  const panel = screen.getByRole("dialog", { name: "Outreach" });
  const name = within(panel).getByRole("textbox", { name: copy.records.blocks.name });

  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Calls" } });
  fireEvent.keyDown(name, { key: "Enter" });

  await waitFor(() => expect(blockWrites()).toEqual([{ method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "all", values: { name: "Calls" }, timeZone: zone, weekStart: "monday" } }]));
  await waitFor(() => expect(pieces("Calls")).toHaveLength(5));
  expect(appliesTo().textContent).toContain(scope.all);
});

test("a series' address with no day opens its next day from today", async () => {
  await openAddress(`/calendar?block=${outreach.id}`);
  await screen.findByRole("dialog", { name: "Outreach" });
  await waitFor(() => expect(address()).toBe(`/calendar?block=${outreach.id}&on=2026-12-09`));
});

test("an address whose day is not one of the series' days opens no panel and stays on its days", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-12`);
  await waitFor(() => expect(address()).toBe("/calendar"));
  expect(screen.queryByRole("dialog", { name: "Outreach" })).toBeNull();
  expect(pieces()).toHaveLength(5);
});

const deletedDay = testRecord(91, { ...outreach.values, ...blockValues({ start: at("2026-12-10", 9), end: at("2026-12-10", 10) }), series: outreach.id, seriesDay: "2026-12-10", skipped: true });

test("an address of a deleted day by the series and day opens no panel", async () => {
  setup([outreach, deletedDay]);
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  await waitFor(() => expect(pieces()).toHaveLength(4));
  await waitFor(() => expect(address()).toBe("/calendar"));
  expect(screen.queryByRole("dialog", { name: "Outreach" })).toBeNull();
  expect(blockWrites()).toEqual([]);
});

test("an address of a deleted day by its own id opens no panel and says the Block doesn't exist", async () => {
  setup([outreach, deletedDay]);
  await openAddress(`/calendar?block=${deletedDay.id}`);
  expect(await screen.findByText(copy.calendar.blockGone)).toBeDefined();
  await waitFor(() => expect(address()).toBe("/calendar"));
  expect(screen.queryByRole("dialog", { name: "Outreach" })).toBeNull();
  expect(blockWrites()).toEqual([]);
});

test("an address of a day outside the shown days shows that day with its panel", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-17`);
  await waitFor(() => expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({ block: outreach.id, on: "2026-12-17", day: "2026-12-17" }));
  await screen.findByRole("dialog", { name: "Outreach" });
  expect(pieceOn("Thursday, December 17")).toBeDefined();
});

test("every 2 weeks draws its days by the week start in Settings", async () => {
  const fortnight = testRecord(91, {
    ...emptyEntityValues(blockType),
    name: "Fortnight",
    color: null,
    ...blockValues({ start: at("2026-11-29", 9), end: at("2026-11-29", 10) }, reminderOf({ at: at("2026-11-29", 9), timed: true }, "weekly", { days: [0, 1], every: 2 })),
  });
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  Object.assign(lists.settings, settingDefaults, { weekStart: "sunday" });
  serve({ records: { blocks: [fortnight] }, fallback: fakeViewsApi([], lists.fetch).fetch, lists: lists.lists });
  await openAddress("/calendar?view=day&day=2026-12-14");
  await screen.findByRole("button", { name: /^Fortnight, / });
});

const repeatRow = () => screen.getByRole("button", { name: new RegExp(`^${copy.records.notes.repeat}`) });

function repeatGroup() {
  if (repeatRow().getAttribute("aria-expanded") === "false") fireEvent.click(repeatRow());
  return screen.getByRole("radiogroup", { name: copy.records.notes.repeat });
}

const foldRepeat = () => fireEvent.click(repeatRow());

async function endWith(name: string) {
  repeatGroup();
  const ends = () => screen.getByRole("combobox", { name: copy.records.notes.ends });
  fireEvent.click(ends());
  fireEvent.click(await screen.findByRole("option", { name }));
  await waitFor(() => expect(ends().getAttribute("title")).toBe(name));
}

test("Weekly on a one-off Block saves its repeat in one change, and the panel then shows that day of it", async () => {
  const single = testRecord(93, { ...emptyEntityValues(blockType), name: "Prep", color: null, ...blockValues({ start: at("2026-12-10", 13), end: at("2026-12-10", 14) }) });
  setup([single]);
  await openAddress(`/calendar?block=${single.id}`);
  await screen.findByRole("dialog", { name: "Prep" });

  fireEvent.click(within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.weekly }));
  expect(blockWrites()).toEqual([]);
  foldRepeat();

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      {
        method: "PATCH",
        url: `/api/entities/blocks/${single.id}`,
        body: blockValues({ start: at("2026-12-10", 13), end: at("2026-12-10", 14) }, reminderOf({ at: at("2026-12-10", 13), timed: true }, "weekly")),
      },
    ]),
  );
  await waitFor(() => expect(address()).toBe(`/calendar?block=${single.id}&on=2026-12-10`));
  expect(screen.queryByRole("alertdialog")).toBeNull();
});

test("Weekly on days that leave out a one-off Block's day moves the Block to the first chosen day on or after it, keeping its length", async () => {
  const single = testRecord(93, { ...emptyEntityValues(blockType), name: "Prep", color: null, ...blockValues({ start: at("2026-12-10", 13), end: at("2026-12-10", 14) }) });
  setup([single]);
  await openAddress(`/calendar?block=${single.id}`);
  await screen.findByRole("dialog", { name: "Prep" });

  fireEvent.click(within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.weekly }));
  const well = screen.getByRole("group", { name: copy.records.notes.repeat });
  fireEvent.click(within(well).getByRole("button", { name: formatWeekdayOf(1, "long") }));
  fireEvent.click(within(well).getByRole("button", { name: formatWeekdayOf(4, "long") }));
  foldRepeat();

  const moved = { start: at("2026-12-14", 13), end: at("2026-12-14", 14) };
  await waitFor(() =>
    expect(blockWrites()).toEqual([{ method: "PATCH", url: `/api/entities/blocks/${single.id}`, body: blockValues(moved, reminderOf({ at: moved.start, timed: true }, "weekly", { days: [1] })) }]),
  );
  await waitFor(() => expect(Object.fromEntries(new URLSearchParams(window.location.search))).toEqual({ block: single.id, on: "2026-12-14", day: "2026-12-14" }));
});

test("Never from one day of a repeating Block stops it from that day on, with no question", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  await screen.findByRole("dialog", { name: "Outreach" });

  fireEvent.click(within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.never }));
  foldRepeat();

  await waitFor(() =>
    expect(blockWrites()).toEqual([
      { method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "after", values: { start: reminderOf({ at: at("2026-12-10", 9), timed: true }, "never") }, timeZone: zone, weekStart: "monday" } },
    ]),
  );
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await waitFor(() => expect(address()).toMatch(/^\/calendar\?block=[^&]+$/));
  expect(address()).not.toContain(outreach.id);
});

test("Ends from one day of a repeating Block sets the series' end day on all days, and Never takes it away", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  await screen.findByRole("dialog", { name: "Outreach" });
  await endWith(copy.records.notes.endings.on);
  const box = screen.getByLabelText(copy.records.notes.endDay) as HTMLInputElement;
  expect(box.min).toBe("2026-12-10");
  expect(box.value).toBe("2027-01-10");

  fireEvent.change(box, { target: { value: "2026-12-31" } });
  foldRepeat();

  const onTheDay = { ...weekdays, at: at("2026-12-10", 9) };
  await waitFor(() =>
    expect(blockWrites()).toEqual([
      { method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "all", values: { start: { ...onTheDay, until: "2026-12-31" } }, timeZone: zone, weekStart: "monday" } },
    ]),
  );
  await endWith(copy.records.notes.endings.never);
  foldRepeat();
  await waitFor(() => expect(blockWrites().at(-1)).toEqual({ method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "all", values: { start: onTheDay }, timeZone: zone, weekStart: "monday" } }));
  expect(blockWrites()).toHaveLength(2);
});

test("many Repeat changes in the panel make one write, when the panel closes, from that day on", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  await screen.findByRole("dialog", { name: "Outreach" });
  const well = () => screen.getByRole("group", { name: copy.records.notes.repeat });
  fireEvent.click(within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.daily }));
  fireEvent.click(within(well()).getByRole("button", { name: "More Days" }));
  fireEvent.click(within(well()).getByRole("radio", { name: copy.optionLists.fixed.repeats.weekly }));
  expect(within(well()).getByText(copy.records.blocks.ruleFrom.day)).toBeDefined();
  await act(async () => {});
  expect(blockWrites()).toEqual([]);

  fireEvent.click(screen.getByRole("button", { name: copy.common.close }));
  await waitFor(() => expect(blockWrites()).toHaveLength(1));
  expect(blockWrites()[0]).toMatchObject({ method: "PATCH", url: dayPath("2026-12-10"), body: { scope: "after", values: { start: { ...weekdays, at: at("2026-12-10", 9), every: 2 } } } });
});

test("Escape in the Repeat well drops its changes and keeps the panel open", async () => {
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-10`);
  const panel = await screen.findByRole("dialog", { name: "Outreach" });
  const never = within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.never });
  fireEvent.click(never);
  fireEvent.keyDown(never, { key: "Escape" });
  expect(repeatRow().getAttribute("aria-expanded")).toBe("false");
  expect(panel.isConnected).toBe(true);
  await act(async () => {});
  expect(blockWrites()).toEqual([]);
});

test("Never on the first day of a repeating Block makes it a one-off, and the address drops the day", async () => {
  const prep = testRecord(94, {
    ...emptyEntityValues(blockType),
    name: "Prep",
    color: null,
    ...blockValues({ start: at("2026-12-10", 13), end: at("2026-12-10", 14) }, reminderOf({ at: at("2026-12-10", 13), timed: true }, "weekly")),
  });
  setup([prep]);
  await openAddress(`/calendar?block=${prep.id}&on=2026-12-10`);
  await screen.findByRole("dialog", { name: "Prep" });

  fireEvent.click(within(repeatGroup()).getByRole("radio", { name: copy.optionLists.fixed.repeats.never }));
  foldRepeat();

  await waitFor(() => expect(blockWrites()).toHaveLength(1));
  expect(blockWrites()[0]?.url).toBe(`/api/entities/blocks/${prep.id}/days/2026-12-10`);
  await waitFor(() => expect(address()).toBe(`/calendar?block=${prep.id}`));
  await act(() => new Promise((done) => setTimeout(done, 50)));
  expect(address()).toBe(`/calendar?block=${prep.id}`);
  expect(screen.queryByRole("combobox", { name: copy.records.notes.ends })).toBeNull();
});
