import {
  applicationType,
  blockType,
  blockValues,
  copy,
  type EntityRecord,
  emptyEntityValues,
  optionLists,
  organizationType,
  reminderOf,
  settingDefaults,
  taskType,
  wallInstant,
} from "@nextrole/shared";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserTimeZone } from "../api/client";
import { api, openAddress, resetPage, serve } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";

const zone = browserTimeZone();
const at = (day: string, hour: number, minute = 0) => wallInstant(day, hour * 60 + minute, zone);
const block = (n: number, name: string, day: string, from: number, to: number) =>
  testRecord(n, { ...emptyEntityValues(blockType), name, color: null, ...blockValues({ start: at(day, from), end: at(day, to) }) });
const outreach = block(80, "Outreach", "2026-12-07", 9, 10);
const prep = block(81, "Interview Prep", "2026-12-09", 13, 14);
const sideProject = block(82, "Side Project", "2026-12-15", 10, 11);
const northpeak = testRecord(60, { ...emptyEntityValues(organizationType), name: "Northpeak" });
const followUp = (n: number, day: string) => testRecord(n, { ...emptyEntityValues(applicationType), organization: northpeak.id, followUp: { at: at(day, 0), timed: false, note: null } });
const taskDay = (day: string, hour?: number) => ({ at: hour === undefined ? `${day}T00:00:00.000Z` : at(day, hour), timed: hour !== undefined, repeat: "never", days: [], anchor: null });
const task = (n: number, title: string, day: string, hour?: number) => testRecord(n, { ...emptyEntityValues(taskType), title, day: taskDay(day, hour), state: "open" });
const tidy = task(400, "Tidy", "2026-12-09");
const callBack = task(401, "Call back", "2026-12-09", 15);
const plan = task(402, "Plan", "2026-12-10");
const weekdays = reminderOf({ at: at("2026-11-30", 9), timed: true }, "weekly", { days: [1, 2, 3, 4, 5] });
const standup = testRecord(90, { ...emptyEntityValues(blockType), name: "Standup", color: null, ...blockValues({ start: at("2026-11-30", 9), end: at("2026-11-30", 10) }, weekdays) });

let settings: Record<string, unknown>;

function setup(records: Record<string, EntityRecord[]> = {}) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  settings = Object.assign(lists.settings, settingDefaults);
  serve({
    records: { organizations: [northpeak], applications: [followUp(61, "2026-12-08")], blocks: [outreach, prep, sideProject], tasks: [tidy, callBack, plan], ...records },
    fallback: fakeViewsApi([], lists.fetch).fetch,
    lists: lists.lists,
  });
}

const listBox = { scrollHeight: 2000, clientHeight: 500 };

function sizeList(sizes: { scrollHeight: number; clientHeight: number } | null) {
  for (const key of ["scrollHeight", "clientHeight"] as const) {
    vi.spyOn(HTMLElement.prototype, key, "get").mockImplementation(function (this: HTMLElement) {
      return sizes && this.dataset.slot === "calendar-list" ? sizes[key] : 0;
    });
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(2026, 11, 9, 12));
  localStorage.clear();
  sizeList(listBox);
  setup();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  localStorage.clear();
  resetPage();
});

const address = () => `${window.location.pathname}${window.location.search}`;
const datedFroms = () => api.fetch.mock.calls.filter(([url]) => url.startsWith("/api/dated?")).map(([url]) => new URLSearchParams(url.slice("/api/dated?".length)).get("from"));
const list = () => document.querySelector<HTMLElement>("[data-slot=calendar-list]") as HTMLElement;
const blockName = (title: string) => new RegExp(`^${title}, ${copy.terms.block.title.one}, `);

function shownDays() {
  const days: [string, string[]][] = [];
  for (const row of list().querySelectorAll("li[data-index]")) {
    const heading = row.querySelector("h3 span");
    if (heading) days.push([heading.textContent ?? "", []]);
    else days.at(-1)?.[1].push(row.querySelector("[data-slot=linked-row-title]")?.textContent ?? "");
  }
  return days;
}

const dayNames = () => shownDays().map(([day]) => day);
const rowOf = (title: string) => within(list()).getByText(title).closest("li") as HTMLElement;

async function openList(path = "/calendar?view=list") {
  await openAddress(path);
  await screen.findByRole("heading", { level: 3, name: new RegExp(`^${copy.common.when.today}`) });
}

const onPhone = async (run: () => Promise<void>) => {
  const width = window.innerWidth;
  window.innerWidth = 360;
  try {
    await run();
  } finally {
    window.innerWidth = width;
  }
};

test("List sits in the view switch beside Day and Week, starts on the day shown, and stays in the address", async () => {
  await openAddress("/calendar?day=2026-12-10&view=day");
  await screen.findByRole("region", { name: "Thursday, December 10" });

  fireEvent.click(within(screen.getByRole("radiogroup", { name: copy.calendar.view })).getByRole("radio", { name: copy.calendar.listView }));

  await waitFor(() => expect(address()).toBe("/calendar?day=2026-12-10&view=list"));
  await waitFor(() => expect(dayNames()[0]).toBe(copy.common.when.tomorrow));
  expect(screen.queryByRole("region", { name: "Thursday, December 10" })).toBeNull();
});

test("Default View List opens the Calendar on List from a tablet up; a phone opens on Day and picks List in Show", async () => {
  settings.calendarView = "list";
  await openList("/calendar");
  cleanup();

  await onPhone(async () => {
    await openAddress("/calendar");
    expect(await screen.findByRole("region", { name: copy.calendar.todayName("Wednesday, December 9") })).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("radio", { name: copy.calendar.listView }));
    await waitFor(() => expect(address()).toBe("/calendar?view=list"));
    await waitFor(() => expect(dayNames()[0]).toBe(copy.common.when.today));
  });
});

test("days from the first day on, headed Today, Tomorrow or the date, empty days left out; in a day all-day items come first, then by time", async () => {
  await openList();

  await waitFor(() =>
    expect(shownDays()).toEqual([
      [copy.common.when.today, ["Tidy", "Interview Prep", "Call back"]],
      [copy.common.when.tomorrow, ["Plan"]],
      ["Tuesday, December 15", ["Side Project"]],
    ]),
  );
  expect(within(list()).queryByText("Outreach")).toBeNull();
  expect(within(list()).queryByText("Northpeak")).toBeNull();
});

test("a repeating Block shows on each of its days, a changed day as changed and a deleted day not at all", async () => {
  const changed = testRecord(91, { ...standup.values, ...blockValues({ start: at("2026-12-10", 11), end: at("2026-12-10", 12) }), series: standup.id, seriesDay: "2026-12-10", skipped: false });
  const deleted = testRecord(92, { ...standup.values, ...blockValues({ start: at("2026-12-11", 9), end: at("2026-12-11", 10) }), series: standup.id, seriesDay: "2026-12-11", skipped: true });
  setup({ blocks: [standup, changed, deleted], tasks: [], applications: [] });
  await openList();

  await waitFor(() =>
    expect(dayNames()).toEqual([
      copy.common.when.today,
      copy.common.when.tomorrow,
      "Monday, December 14",
      "Tuesday, December 15",
      "Wednesday, December 16",
      "Thursday, December 17",
      "Friday, December 18",
    ]),
  );
  expect(shownDays().every(([, rows]) => rows.join() === "Standup")).toBe(true);
  const [today, tomorrow] = within(list()).getAllByRole("button", { name: blockName("Standup") });
  expect(today?.textContent).toMatch(/9:00/);
  expect(tomorrow?.textContent).toMatch(/11:00/);
});

test("a Task's tick writes in place, and its name opens the Task", async () => {
  await openList();
  const box = await within(list()).findByRole("checkbox", { name: "Tidy" });

  fireEvent.click(box);
  await waitFor(() => expect(api.writes.some((write) => write.method === "PATCH" && write.url === `/api/entities/tasks/${tidy.id}`)).toBe(true));
  expect(
    within(list())
      .getByRole("link", { name: /Call back/ })
      .getAttribute("href"),
  ).toBe(`/tasks/${callBack.id}`);
});

test("a Block opens its panel with its address, as on the grid; another item opens its record", async () => {
  const soon = followUp(62, "2026-12-10");
  setup({ applications: [soon] });
  await openList();

  fireEvent.click(await within(list()).findByRole("button", { name: blockName("Interview Prep") }));
  await waitFor(() => expect(new URLSearchParams(window.location.search).get("block")).toBe(prep.id));
  expect(await screen.findByRole("dialog", { name: "Interview Prep" })).toBeDefined();
  expect(rowOf("Interview Prep").dataset.state).toBe("selected");
  expect(
    within(list())
      .getByRole("link", { name: /Northpeak/ })
      .getAttribute("href"),
  ).toBe(`/applications/${soon.id}`);
});

test("Next Week, Previous Week and Today move the first day, and scrolling near the end reads the next week", async () => {
  await openList();
  await waitFor(() => expect(datedFroms()).toContain("2026-12-14"));
  expect(datedFroms()).not.toContain("2026-12-21");

  const box = list();
  box.scrollTop = listBox.scrollHeight - listBox.clientHeight;
  fireEvent.scroll(box);
  await waitFor(() => expect(datedFroms()).toContain("2026-12-21"));

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextWeek }));
  await waitFor(() => expect(address()).toBe("/calendar?view=list&day=2026-12-16"));
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.previousWeek }));
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.previousWeek }));
  await waitFor(() => expect(address()).toBe("/calendar?view=list&day=2026-12-02"));
  await waitFor(() => expect(dayNames().slice(0, 2)).toEqual(["Monday, December 7", "Tuesday, December 8"]));

  fireEvent.click(screen.getByRole("button", { name: copy.common.when.today }));
  await waitFor(() => expect(address()).toBe("/calendar?view=list"));
  await waitFor(() => expect(dayNames()[0]).toBe(copy.common.when.today));
});

test("past four empty weeks reading stops with Show Later Days, which reads four more; with nothing at all the list says so", async () => {
  sizeList(null);
  setup({ blocks: [prep], tasks: [], applications: [] });
  await openList();

  const later = await within(list()).findByRole("button", { name: copy.calendar.showLater });
  const froms = datedFroms();
  expect(froms).toContain("2027-01-04");
  expect(froms).not.toContain("2027-01-11");

  fireEvent.click(later);
  await waitFor(() => expect(datedFroms()).toContain("2027-02-01"));
  expect(datedFroms()).not.toContain("2027-02-08");

  cleanup();
  setup({ blocks: [], tasks: [], applications: [] });
  await openAddress("/calendar?view=list");
  expect(await screen.findByText(copy.calendar.listEmpty)).toBeDefined();
});

test("search narrows the list by name, and a group hidden in Show is hidden here too", async () => {
  await openList();
  await within(list()).findByText("Side Project");

  fireEvent.change(screen.getByRole("textbox", { name: copy.lists.search.label }), { target: { value: "prep" } });
  await waitFor(() => expect(shownDays()).toEqual([[copy.common.when.today, ["Interview Prep"]]]));

  fireEvent.change(screen.getByRole("textbox", { name: copy.lists.search.label }), { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
  fireEvent.click(await screen.findByRole("checkbox", { name: copy.terms.task.title.many }));
  await waitFor(() =>
    expect(shownDays()).toEqual([
      [copy.common.when.today, ["Interview Prep"]],
      ["Tuesday, December 15", ["Side Project"]],
    ]),
  );
});

test("a day's Add menu drafts a Block on that day, or opens a box that adds Tasks on that day", async () => {
  await openList();
  const addTo = async (day: string) => fireEvent.click(await screen.findByRole("button", { name: copy.calendar.addOn(day) }));

  await addTo(copy.common.when.tomorrow);
  fireEvent.click(await screen.findByRole("menuitem", { name: copy.records.tasks.add }));
  const box = await within(list()).findByRole("textbox", { name: copy.records.tasks.add });
  expect(document.activeElement).toBe(box);
  fireEvent.change(box, { target: { value: "Send notes" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(api.writes.filter((write) => write.method === "POST")).toHaveLength(1));
  expect(api.writes[0]?.body).toMatchObject({ title: "Send notes", day: { at: "2026-12-10T00:00:00.000Z", timed: false } });
  fireEvent.keyDown(within(list()).getByRole("textbox", { name: copy.records.tasks.add }), { key: "Escape" });
  await waitFor(() => expect(within(list()).queryByRole("textbox")).toBeNull());
  expect(document.activeElement).toBe(screen.getByRole("button", { name: copy.calendar.addOn(copy.common.when.tomorrow) }));

  await addTo(copy.common.when.tomorrow);
  fireEvent.click(await screen.findByRole("menuitem", { name: copy.records.page.new(copy.terms.block) }));
  await screen.findByRole("dialog", { name: copy.records.page.new(copy.terms.block) });
  expect((screen.getByLabelText(copy.common.date) as HTMLInputElement).value).toBe("2026-12-10");
});

test("a Block across a week's edge shows once on the day it starts, and one begun before the first day shows on the first day", async () => {
  const late = testRecord(83, { ...emptyEntityValues(blockType), name: "Late Shift", color: null, ...blockValues({ start: at("2026-12-13", 22), end: at("2026-12-14", 2) }) });
  const night = testRecord(84, { ...emptyEntityValues(blockType), name: "Night Study", color: null, ...blockValues({ start: at("2026-12-09", 20), end: at("2026-12-10", 8) }) });
  setup({ blocks: [late, night], tasks: [], applications: [] });
  await openAddress("/calendar?view=list&day=2026-12-10");

  await waitFor(() =>
    expect(shownDays()).toEqual([
      [copy.common.when.tomorrow, ["Night Study"]],
      ["Sunday, December 13", ["Late Shift"]],
    ]),
  );
});

test("a later week that can't be read says so with Retry, and Retry reads it", async () => {
  const rest = globalThis.fetch;
  let refuse = true;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/dated?from=2026-12-14") && refuse) return Response.json({ message: "Nope." }, { status: 400 });
    return rest(url, init);
  });
  await openList();

  const alert = await screen.findByRole("alert");
  expect(within(alert).getByText(copy.calendar.loadError)).toBeDefined();
  expect(dayNames()[0]).toBe(copy.common.when.today);
  refuse = false;
  fireEvent.click(within(alert).getByRole("button", { name: copy.common.retry }));
  await waitFor(() => expect(dayNames()).toContain("Tuesday, December 15"));
  expect(screen.queryByRole("alert")).toBeNull();
});

test("a nightly Block shows its carried part first and its own start after, with no clash on a week's first day", async () => {
  const errors = vi.spyOn(console, "error");
  const nightly = reminderOf({ at: at("2026-11-30", 23), timed: true }, "weekly", { days: [0, 1, 2, 3, 4, 5, 6] });
  const reading = testRecord(85, { ...emptyEntityValues(blockType), name: "Late Reading", color: null, ...blockValues({ start: at("2026-11-30", 23), end: at("2026-12-01", 0, 30) }, nightly) });
  setup({ blocks: [reading], tasks: [], applications: [] });
  await openAddress("/calendar?view=list&day=2026-12-14");

  await waitFor(() => expect(shownDays()[0]).toEqual(["Monday, December 14", ["Late Reading", "Late Reading"]]));
  const [carried, own] = within(list())
    .getAllByRole("button", { name: blockName("Late Reading") })
    .map((button) => button.closest("li")?.textContent ?? "");
  expect(carried).toMatch(/12:00/);
  expect(own).toMatch(/11:00/);
  expect(errors.mock.calls.filter(([message]) => String(message).includes("same key"))).toEqual([]);
});

test("with everything hidden in Show the empty list says so, and Show All brings it back", async () => {
  sizeList(null);
  setup({ blocks: [], tasks: [plan], applications: [] });
  await openAddress("/calendar?view=list");
  await screen.findByText("Plan");

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.show }));
  fireEvent.click(await screen.findByRole("checkbox", { name: copy.terms.task.title.many }));
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  expect(await screen.findByText(/Some kinds are hidden in Show/, {}, { timeout: 3000 })).toBeDefined();
  fireEvent.click(within(list()).getByRole("button", { name: copy.calendar.showAll }));
  expect(await within(list()).findByText("Plan")).toBeDefined();
});
