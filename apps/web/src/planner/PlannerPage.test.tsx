import {
  blockType,
  copy,
  type EntityRecord,
  emptyEntityValues,
  goalNumberKey,
  goalOnKey,
  type HandGoal,
  handGoalsPath,
  optionLists,
  type RoutineValues,
  routineStart,
  settingDefaults,
  settingDefinitions,
} from "@nextrole/shared";
import { act, cleanup, createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
import type { Editor } from "@tiptap/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { browserTimeZone } from "../api/client";
import { api, openAddress, resetPage, serve, toastOf, watchUndo } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { type FakeGoalsApi, fakeGoalsApi } from "../goals/fake-api";
import { fakeOptionListsApi, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";
import { fakeRoutineApi } from "./fake-api";

const zone = browserTimeZone();
const routineOf = (n: number, values: RoutineValues): EntityRecord =>
  testRecord(n, { ...emptyEntityValues(blockType), name: values.name, color: values.color, ...routineStart(values, "2026-12-14", zone), routine: true });
const outreach = routineOf(90, { name: "Outreach", color: null, start: "09:00", end: "10:00", days: [1, 3], remind: null, notes: null });
const routineWrites = () => api.writes.filter((write) => write.url.startsWith("/api/routine"));
const pieces = (title = "Outreach") => screen.getAllByRole("button", { name: new RegExp(`^${title}, `), hidden: true }).filter((piece) => !piece.closest("[inert]"));
const pieceOn = (day: string, title = "Outreach") => within(screen.getByRole("group", { name: day, hidden: true })).getByRole("button", { name: new RegExp(`^${title}, `), hidden: true });
const panel = () => screen.getByRole("dialog");
const columnWidth = 100;

const gym: HandGoal = { id: "gym", name: "Gym", number: 3, on: true };
let goals: FakeGoalsApi;
let stored: Record<string, unknown>;

function setup(blocks: EntityRecord[] = [outreach], settings: Record<string, unknown> = {}, handGoals: HandGoal[] = [gym]) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  stored = Object.assign(lists.settings, settingDefaults, settings);
  const views = fakeViewsApi([], lists.fetch);
  goals = fakeGoalsApi({ goals: handGoals, today: "2026-12-09" });
  serve({ records: { blocks: structuredClone(blocks) }, fallback: (url, init) => (url.startsWith(handGoalsPath) ? goals.fetch(url, init) : views.fetch(url, init)), lists: lists.lists });
  vi.stubGlobal("fetch", fakeRoutineApi(api, globalThis.fetch).fetch);
}

const onWide = async (run: () => Promise<void>) => {
  const width = window.innerWidth;
  window.innerWidth = 1440;
  try {
    await run();
  } finally {
    window.innerWidth = width;
  }
};
const toastSaid = (kind: "added" | "changed" | "moved" | "resized" | "deleted") => copy.changes.toast.one(copy.terms.routineBlock, copy.changes.toast.verbs[kind]);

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

async function openPlanner(path = "/planner") {
  await openAddress(path);
  await waitFor(() => expect(pieces().length).toBeGreaterThan(0));
  const grid = document.querySelector<HTMLElement>("[data-slot=calendar-grid]") as HTMLElement;
  vi.spyOn(grid, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 7 * columnWidth, 2400));
  document.querySelectorAll<HTMLElement>("[data-slot=calendar-day]").forEach((column, index) => {
    vi.spyOn(column, "getBoundingClientRect").mockReturnValue(new DOMRect(index * columnWidth, 0, columnWidth, 2400));
  });
}

function drag(piece: HTMLElement, from: { x: number; y: number }, to: { x: number; y: number }) {
  fireEvent.pointerDown(piece, { pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, clientX: from.x, clientY: from.y });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: to.x, clientY: to.y });
  fireEvent.pointerUp(window, { pointerId: 1, clientX: to.x, clientY: to.y });
}

test("the week has no dates: its columns follow week start, each head counts its Blocks, and the subtitle sums the week's hours", async () => {
  setup([outreach], { weekStart: "sunday" });
  await openPlanner();

  const columns = [...document.querySelectorAll("[data-slot=calendar-day]")].map((column) => column.getAttribute("aria-label"));
  expect(columns).toEqual(["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]);
  expect(screen.getByRole("group", { name: copy.calendar.planDay("Monday", 1) })).toBeDefined();
  expect(screen.getByRole("group", { name: copy.calendar.planDay("Tuesday", 0) })).toBeDefined();
  expect(screen.getByText(copy.planner.hoursAWeek(2))).toBeDefined();
  expect(pieceOn("Monday").querySelector("[data-slot=routine-mark]")).toBeNull();
  expect(pieceOn("Monday").getAttribute("aria-label")).toContain(copy.planner.routineBlockOn("Monday"));
});

test("the heads count nothing until the Routine has loaded", async () => {
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url.startsWith("/api/routine") && (init?.method ?? "GET") === "GET" ? new Promise(() => {}) : served(url, init)));
  await openAddress("/planner");
  await waitFor(() => expect(document.querySelectorAll("[data-slot=calendar-plan-head]")).toHaveLength(7));

  expect(screen.queryByRole("group", { name: copy.calendar.planDay("Monday", 0) })).toBeNull();
  expect(screen.queryByText(copy.planner.hoursAWeek(0))).toBeNull();
});

test("+ on a day opens a new Block on that weekday after its last Block, and a name saves it once on all its chosen days", async () => {
  await openPlanner();
  fireEvent.click(screen.getByRole("button", { name: copy.calendar.addOn("Wednesday") }));
  const name = await screen.findByRole("textbox", { name: copy.records.blocks.name });
  fireEvent.click(within(panel()).getByRole("button", { name: "Friday" }));
  fireEvent.change(name, { target: { value: "Reading" } });
  fireEvent.blur(name);

  await waitFor(() =>
    expect(routineWrites()).toEqual([
      { method: "POST", url: "/api/routine", body: { values: { name: "Reading", color: null, start: "10:00", end: "11:00", days: [3, 5], remind: null, notes: null }, timeZone: zone } },
    ]),
  );
  await waitFor(() => expect(pieces("Reading")).toHaveLength(2));
});

test("a drag to the next column moves that one weekday and sends nothing else", async () => {
  await openPlanner();
  drag(pieceOn("Monday"), { x: 50, y: 910 }, { x: 150, y: 910 });

  await waitFor(() => expect(routineWrites()).toEqual([{ method: "PATCH", url: `/api/routine/${outreach.id}`, body: { values: { days: [2, 3] }, timeZone: zone } }]));
  await waitFor(() => expect(pieceOn("Tuesday")).toBeDefined());
  expect(await screen.findByText(toastSaid("moved"))).toBeDefined();
  expect(within(screen.getByRole("group", { name: "Monday", hidden: true })).queryByRole("button", { name: /^Outreach, /, hidden: true })).toBeNull();
});

test("a drag onto a day the Block already has keeps it on its own day and takes the new time", async () => {
  await openPlanner();
  drag(pieceOn("Monday"), { x: 50, y: 910 }, { x: 250, y: 1010 });

  await waitFor(() => expect(routineWrites()).toEqual([{ method: "PATCH", url: `/api/routine/${outreach.id}`, body: { values: { start: "10:00", end: "11:00" }, timeZone: zone } }]));
  expect(screen.getByText(copy.calendar.movedTo("Outreach", "Monday", copy.calendar.timeRange("10:00 AM", "11:00 AM")))).toBeDefined();
  await waitFor(() => expect(pieceOn("Wednesday").getAttribute("aria-label")).toContain("10:00 AM"));
});

test("a weekday in the panel adds or removes that day in one write, and the last chosen day stays", async () => {
  const single = routineOf(91, { name: "Review", color: null, start: "16:00", end: "17:00", days: [5], remind: null, notes: null });
  setup([outreach, single]);
  await openPlanner(`/planner?block=${outreach.id}`);
  await screen.findByRole("dialog", { name: "Outreach" });
  fireEvent.click(within(panel()).getByRole("button", { name: "Friday" }));

  await waitFor(() => expect(routineWrites()).toEqual([{ method: "PATCH", url: `/api/routine/${outreach.id}`, body: { values: { days: [1, 3, 5] }, timeZone: zone } }]));
  await waitFor(() => expect(pieces()).toHaveLength(3));
  expect(screen.queryByText(toastSaid("changed"))).toBeNull();

  fireEvent.click(pieceOn("Friday", "Review"));
  await screen.findByRole("dialog", { name: "Review" });
  const friday = within(panel()).getByRole("button", { name: "Friday" });
  fireEvent.click(friday);
  await act(async () => {});
  expect(friday.getAttribute("aria-pressed")).toBe("true");
  expect(routineWrites()).toHaveLength(1);
});

test("a rename in the panel saves at once with no toast, as a field edit, and every copy shows the new name", async () => {
  await openPlanner(`/planner?block=${outreach.id}`);
  const name = within(await screen.findByRole("dialog", { name: "Outreach" })).getByRole("textbox", { name: copy.records.blocks.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Calls" } });
  fireEvent.keyDown(name, { key: "Enter" });

  await waitFor(() => expect(routineWrites()).toEqual([{ method: "PATCH", url: `/api/routine/${outreach.id}`, body: { values: { name: "Calls" }, timeZone: zone } }]));
  await waitFor(() => expect(pieces("Calls")).toHaveLength(2));
  expect(screen.queryAllByRole("button", { name: /^Outreach, /, hidden: true })).toEqual([]);
  await act(async () => {});
  expect(screen.queryByText(toastSaid("changed"))).toBeNull();
});

test("Delete in the panel deletes the Routine Block from every day in one write, and its toast's Undo asks for one undo", async () => {
  const undo = watchUndo();
  await openPlanner(`/planner?block=${outreach.id}`);
  await screen.findByRole("dialog", { name: "Outreach" });
  fireEvent.click(within(panel()).getByRole("button", { name: copy.records.delete.action(copy.terms.block) }));

  await waitFor(() => expect(routineWrites()).toEqual([{ method: "DELETE", url: `/api/routine/${outreach.id}?timeZone=${encodeURIComponent(zone)}` }]));
  await waitFor(() => expect(screen.queryAllByRole("button", { name: /^Outreach, /, hidden: true })).toEqual([]));
  const toast = toastOf(await screen.findByText(copy.changes.toast.one(copy.terms.routineBlock, copy.changes.toast.verbs.deleted)));
  fireEvent.click(within(toast).getByRole("button", { name: copy.app.undo.button }));

  await waitFor(() => expect(undo.undone).toEqual(undo.written));
  expect(undo.written).toHaveLength(1);
});

test("the Delete key on a copy deletes the whole Routine Block in one write, and its open panel closes once, leaving the Planner where it was", async () => {
  await openPlanner("/planner");
  fireEvent.click(pieceOn("Monday"));
  await screen.findByRole("dialog", { name: "Outreach" });
  const back = vi.spyOn(window.history, "back");
  const go = vi.spyOn(window.history, "go");
  fireEvent.keyDown(pieceOn("Wednesday"), { key: "Delete" });

  await waitFor(() => expect(routineWrites()).toEqual([{ method: "DELETE", url: `/api/routine/${outreach.id}?timeZone=${encodeURIComponent(zone)}` }]));
  await waitFor(() => expect(screen.queryAllByRole("button", { name: /^Outreach, /, hidden: true })).toEqual([]));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await act(async () => {});
  expect(back.mock.calls.length + go.mock.calls.length).toBe(1);
  expect(`${window.location.pathname}${window.location.search}`).toBe("/planner");
});

test("Ctrl+Z after a quiet edit in the panel takes it back", async () => {
  await openPlanner(`/planner?block=${outreach.id}`);
  const name = within(await screen.findByRole("dialog", { name: "Outreach" })).getByRole("textbox", { name: copy.records.blocks.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Calls" } });
  fireEvent.keyDown(name, { key: "Enter" });
  await waitFor(() => expect(pieces("Calls")).toHaveLength(2));
  expect(screen.queryByText(toastSaid("changed"))).toBeNull();

  const undo = vi.fn(async () => {
    api.records.blocks = [structuredClone(outreach)];
    return Response.json({ undone: { id: "routine-change-1", label: "undone" } });
  });
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url === "/api/changes/undo-latest" ? undo() : rest(url, init)));
  fireEvent.keyDown(window, { key: "z", ctrlKey: true });

  await waitFor(() => expect(undo).toHaveBeenCalledTimes(1));
  await waitFor(() => expect(pieces("Outreach")).toHaveLength(2));
});

test("a Planner change shows on the Calendar when it opens again, with no frame of the old time", async () => {
  const today = testRecord(92, {
    ...emptyEntityValues(blockType),
    name: "Outreach",
    color: null,
    ...routineStart({ name: "Outreach", color: null, start: "09:00", end: "10:00", days: [3], remind: null, notes: null }, "2026-12-09", zone),
    routine: true,
  });
  setup([today]);
  await openAddress("/calendar");
  await screen.findByRole("button", { name: /^Outreach, /, hidden: true });
  fireEvent.click(screen.getAllByRole("link", { name: copy.app.nav.planner, hidden: true })[0] as HTMLElement);
  await waitFor(() => expect(pieceOn("Wednesday")).toBeDefined());
  fireEvent.click(pieceOn("Wednesday"));
  const name = within(await screen.findByRole("dialog", { name: "Outreach" })).getByRole("textbox", { name: copy.records.blocks.name });
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Calls" } });
  fireEvent.keyDown(name, { key: "Enter" });
  await waitFor(() => expect(pieces("Calls")).toHaveLength(1));
  await act(async () => {});

  const seen = new Set<string>();
  const observer = new MutationObserver(() => {
    for (const item of document.querySelectorAll("[data-slot=calendar-item]")) seen.add(item.getAttribute("aria-label")?.split(",")[0] ?? "");
  });
  observer.observe(document.body, { subtree: true, childList: true, attributes: true });
  fireEvent.click(screen.getAllByRole("link", { name: copy.app.nav.calendar, hidden: true })[0] as HTMLElement);
  await screen.findByRole("button", { name: /^Calls, /, hidden: true });
  observer.disconnect();

  expect(seen.has("Outreach")).toBe(false);
});

const goalsRegion = () => screen.findByRole("region", { name: copy.goals.title });

test("from md to xl the Routine, Goals and Week switch is the section nav under the page bar, as in Settings; Goals shows the Goal rows with no counts, with show=goals in the address", async () => {
  goals.week.counts.applied = 4;
  await openPlanner();
  expect(screen.queryByRole("button", { name: copy.records.page.new(copy.terms.block) })).toBeNull();
  expect(screen.queryByText(copy.planner.intro)).toBeNull();
  expect(within(document.querySelector("header") as HTMLElement).queryByRole("navigation", { name: copy.planner.show })).toBeNull();
  expect(
    within(screen.getByRole("navigation", { name: copy.planner.show }))
      .getByRole("link", { name: copy.planner.routine })
      .getAttribute("aria-current"),
  ).toBe("page");
  fireEvent.click(screen.getByRole("link", { name: copy.goals.title }));

  await waitFor(() => expect(window.location.search).toBe("?show=goals"));
  const region = await goalsRegion();
  expect(await within(region).findByRole("switch", { name: "Gym" })).toBeDefined();
  expect(within(region).getByRole("region", { name: copy.goals.byYou })).toBeDefined();
  expect(within(region).queryByText(copy.goals.of(4, 10))).toBeNull();
  expect(within(region).queryByRole("button", { name: copy.goals.more("Gym") })).toBeNull();
  expect(within(region).queryByRole("region", { name: copy.planner.week })).toBeNull();
  expect(within(region).getByRole("switch", { name: copy.goals.callsHeld }).getAttribute("aria-checked")).toBe("false");
  expect(document.querySelector("[data-slot=calendar-grid]")).toBeNull();

  fireEvent.click(screen.getByRole("link", { name: copy.planner.routine }));
  await waitFor(() => expect(window.location.search).toBe(""));
  await waitFor(() => expect(pieces()).toHaveLength(2));
});

test("Week shows the Week group alone with show=week: Week Starts On, Day Starts and Day Ends with no descriptions, which save as in Settings and turn the week at once", async () => {
  const calendar = copy.app.settings.calendar;
  await openPlanner();
  fireEvent.click(screen.getByRole("link", { name: copy.planner.week }));
  await waitFor(() => expect(window.location.search).toBe("?show=week"));
  const week = await screen.findByRole("region", { name: copy.planner.week });

  expect(screen.queryByRole("region", { name: copy.goals.title })).toBeNull();
  expect([...week.querySelectorAll("[data-setting-row] [data-slot=field-label]")].map((label) => label.textContent)).toEqual([
    calendar.weekStart.label,
    calendar.calendarFrom.label,
    calendar.calendarTo.label,
  ]);
  expect(within(week).queryByText(calendar.calendarFrom.description)).toBeNull();
  fireEvent.click(within(week).getByRole("radio", { name: calendar.weekStart.sunday }));
  await waitFor(() => expect(stored.weekStart).toBe("sunday"));

  const to = within(week).getByLabelText(calendar.calendarTo.label) as HTMLInputElement;
  to.focus();
  fireEvent.change(to, { target: { value: "08:00" } });
  fireEvent.blur(to);
  expect(await within(week).findByText(calendar.endsAfterStarts)).toBeDefined();
  expect(stored.calendarTo).toBe("22:00");

  const from = within(week).getByLabelText(calendar.calendarFrom.label) as HTMLInputElement;
  from.focus();
  fireEvent.change(from, { target: { value: "07:00" } });
  fireEvent.blur(from);
  await waitFor(() => expect(stored.calendarFrom).toBe("07:00"));

  fireEvent.click(screen.getByRole("link", { name: copy.planner.routine }));
  await waitFor(() => expect(document.querySelector("[data-slot=calendar-day]")?.getAttribute("aria-label")).toBe("Sunday"));
});

test.each([
  ["a phone", 412],
  ["md", 1024],
  ["xl", 1440],
])("an empty Routine says how to add a Block on %s", async (_, width) => {
  setup([]);
  const was = window.innerWidth;
  window.innerWidth = width;
  try {
    await openAddress("/planner");
    expect(await screen.findByText(copy.planner.intro)).toBeDefined();
  } finally {
    window.innerWidth = was;
  }
});

test("an address with show=week opens on the Week", async () => {
  await openAddress("/planner?show=week");
  expect(await screen.findByRole("region", { name: copy.planner.week })).toBeDefined();
  expect(screen.getByRole("link", { name: copy.planner.week }).getAttribute("aria-current")).toBe("page");
});

test("the head's Back arrow goes back to the page before, else to the Calendar", async () => {
  await openPlanner();
  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
  await waitFor(() => expect(window.location.pathname).toBe("/calendar"));
});

test("leaving the Goals for another page never draws the Routine on the way out", async () => {
  await openAddress("/planner?show=goals");
  await goalsRegion();
  const drawn: boolean[] = [];
  const watch = new MutationObserver(() => drawn.push(document.querySelector("[data-slot=calendar-plan-head]") !== null));
  watch.observe(document.body, { childList: true, subtree: true });
  fireEvent.click(screen.getAllByRole("link", { name: copy.app.nav.calendar })[0] as HTMLElement);

  await waitFor(() => expect(document.querySelector("[data-slot=calendar-day-cell]")).not.toBeNull());
  watch.disconnect();
  expect(drawn).not.toContain(true);
});

test("a counted Goal's switch and weekly number save in place", async () => {
  await openAddress("/planner?show=goals");
  const region = await goalsRegion();
  const people = settingDefinitions[goalNumberKey("peopleAdded")].label;
  expect(within(region).queryByRole("textbox", { name: people })).toBeNull();

  fireEvent.click(await within(region).findByRole("switch", { name: copy.goals.peopleAdded }));
  await waitFor(() => expect(stored[goalOnKey("peopleAdded")]).toBe(true));
  expect(await within(region).findByRole("textbox", { name: people })).toBeDefined();

  const box = within(region).getByRole("textbox", { name: settingDefinitions[goalNumberKey("applied")].label }) as HTMLTextAreaElement;
  box.focus();
  fireEvent.change(box, { target: { value: "12" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(stored[goalNumberKey("applied")]).toBe(12));
});

test("from xl the Goals are the page's right panel with no switch, and an open Block takes the panel's place until it closes", async () => {
  await onWide(async () => {
    await openPlanner();
    const aside = await screen.findByRole("complementary", { name: copy.goals.title });
    expect(await within(aside).findByRole("switch", { name: "Gym" })).toBeDefined();
    expect(screen.queryByRole("navigation", { name: copy.planner.show })).toBeNull();
    expect(document.querySelector("[data-slot=list-toolbar]")).toBeNull();
    expect(within(aside).getByRole("region", { name: copy.planner.week })).toBeDefined();

    fireEvent.click(pieceOn("Monday"));
    await screen.findByRole("dialog", { name: "Outreach" });
    await waitFor(() => expect(screen.queryByRole("complementary", { name: copy.goals.title, hidden: true })).toBeNull());

    fireEvent.keyDown(document.activeElement as Element, { key: "Escape" });
    expect(await screen.findByRole("complementary", { name: copy.goals.title })).toBeDefined();
  });
});

const onPhone = async (run: () => Promise<void>) => {
  const width = window.innerWidth;
  window.innerWidth = 412;
  try {
    await run();
  } finally {
    window.innerWidth = width;
  }
};
const shownColumns = () => [...document.querySelectorAll("[data-slot=calendar-day]")].filter((column) => !column.closest("[inert]")).map((column) => column.getAttribute("aria-label"));
const weekdayTab = (name: RegExp) => screen.getByRole("tab", { name, hidden: true });
const pickTab = (name: RegExp) => fireEvent.mouseDown(weekdayTab(name), { button: 0 });
const touchAt = (kind: "pointerDown" | "pointerMove" | "pointerUp", target: Element | Window, clientX: number, time: number) => {
  const event = createEvent[kind](target, { pointerId: 1, pointerType: "touch", isPrimary: true, button: 0, clientX, clientY: 300 });
  Object.defineProperty(event, "timeStamp", { value: time });
  fireEvent(target, event);
};
const swipe = (by: 1 | -1) => {
  const surface = screen.getByRole("tabpanel");
  const [from, to] = by === 1 ? [300, 100] : [100, 300];
  touchAt("pointerDown", surface, from, 0);
  touchAt("pointerMove", window, (from + to) / 2, 50);
  touchAt("pointerUp", window, to, 100);
};

test("on a phone the Planner shows one weekday, today's first; the weekday strip counts each day's Blocks and picks a day", async () => {
  await onPhone(async () => {
    await openPlanner();
    expect(shownColumns()).toEqual(["Wednesday"]);
    expect(weekdayTab(/^Monday, 1 /).getAttribute("aria-selected")).toBe("false");
    expect(weekdayTab(/^Tuesday, 0 /)).toBeDefined();
    expect(weekdayTab(/^Wednesday, 1 /).getAttribute("aria-selected")).toBe("true");

    pickTab(/^Tuesday/);
    await waitFor(() => expect(shownColumns()).toEqual(["Tuesday"]));
    expect(pieces()).toEqual([]);
    expect(screen.getByRole("group", { name: copy.calendar.planDay("Tuesday", 0) })).toBeDefined();
  });
});

test("on a phone a swipe steps to the next or previous weekday and wraps around the week", async () => {
  await onPhone(async () => {
    await openPlanner();
    swipe(1);
    await waitFor(() => expect(shownColumns()).toEqual(["Thursday"]));
    pickTab(/^Sunday/);
    await waitFor(() => expect(shownColumns()).toEqual(["Sunday"]));
    swipe(1);
    await waitFor(() => expect(shownColumns()).toEqual(["Monday"]));
    swipe(-1);
    await waitFor(() => expect(shownColumns()).toEqual(["Sunday"]));
    expect(weekdayTab(/^Sunday/).getAttribute("aria-selected")).toBe("true");
  });
});

test("on a phone a name typed in an open Block's sheet saves once when Back closes it", async () => {
  await onPhone(async () => {
    await openPlanner();
    fireEvent.click(pieceOn("Wednesday"));
    const name = within(await screen.findByRole("dialog", { name: "Outreach" })).getByRole("textbox", { name: copy.records.blocks.name });
    act(() => name.focus());
    fireEvent.change(name, { target: { value: "Outreach Q" } });
    act(() => window.history.back());

    await waitFor(() => expect(routineWrites()).toEqual([{ method: "PATCH", url: `/api/routine/${outreach.id}`, body: { values: { name: "Outreach Q" }, timeZone: zone } }]));
    await waitFor(() => expect(pieceOn("Wednesday", "Outreach Q")).toBeDefined());
    expect(`${window.location.pathname}${window.location.search}`).toBe("/planner");
  });
});

test("Escape in an open Block's name takes the typed name back, and a second Escape closes the panel with nothing saved", async () => {
  await openPlanner(`/planner?block=${outreach.id}`);
  const name = within(await screen.findByRole("dialog", { name: "Outreach" })).getByRole("textbox", { name: copy.records.blocks.name }) as HTMLTextAreaElement;
  act(() => name.focus());
  fireEvent.change(name, { target: { value: "Gone" } });
  fireEvent.keyDown(name, { key: "Escape" });
  await waitFor(() => expect(name.value).toBe("Outreach"));
  fireEvent.keyDown(name, { key: "Escape" });

  await waitFor(() => expect(window.location.search).toBe(""));
  await act(async () => {});
  expect(routineWrites()).toEqual([]);
});

test("on a phone a tap on a Block opens its sheet and Back closes it; the day's + adds on the picked weekday", async () => {
  await onPhone(async () => {
    await openPlanner();
    fireEvent.click(pieceOn("Wednesday"));
    expect(await screen.findByRole("dialog", { name: "Outreach" })).toBeDefined();
    act(() => window.history.back());
    await waitFor(() => expect(`${window.location.pathname}${window.location.search}`).toBe("/planner"));
    await waitFor(() => expect(pieceOn("Wednesday").dataset.selected).toBeUndefined());

    pickTab(/^Friday/);
    await waitFor(() => expect(shownColumns()).toEqual(["Friday"]));
    fireEvent.click(screen.getByRole("button", { name: copy.calendar.addOn("Friday"), hidden: true }));
    await screen.findByRole("textbox", { name: copy.records.blocks.name });
    expect(within(panel()).getByRole("button", { name: "Friday" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(panel()).getByRole("button", { name: "Wednesday" }).getAttribute("aria-pressed")).toBe("false");
  });
});

test("on a phone a Block opened by its address shows on one of its own weekdays", async () => {
  const review = routineOf(91, { name: "Review", color: null, start: "16:00", end: "17:00", days: [5], remind: null, notes: null });
  setup([outreach, review]);
  await onPhone(async () => {
    await openAddress(`/planner?block=${review.id}`);
    expect(await screen.findByRole("dialog", { name: "Review" })).toBeDefined();
    await waitFor(() => expect(shownColumns()).toEqual(["Friday"]));
  });
});

test("a note and Remind set in the panel save to the Routine Block, and the Calendar shows the note on its day", async () => {
  await openPlanner();
  fireEvent.click(pieceOn("Wednesday"));
  await screen.findByRole("dialog", { name: "Outreach" });
  const notesBox = () => within(panel()).getByRole("textbox", { name: copy.terms.notes.title }) as HTMLElement & { editor: Editor };
  const box = notesBox();
  act(() => {
    box.focus();
    box.editor.commands.insertContent("Warm intros first");
  });
  fireEvent.blur(box);
  const notes = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Warm intros first" }] }] };
  await waitFor(() => expect(routineWrites().map((write) => write.body)).toEqual([{ values: { notes }, timeZone: zone }]));
  const remind = within(panel()).getByRole("button", { name: new RegExp(`^${copy.records.blocks.remind}, `) });
  fireEvent.click(remind);
  fireEvent.click(await screen.findByRole("radio", { name: copy.common.lead.atStart }));
  fireEvent.click(remind);
  await waitFor(() => expect(routineWrites()[1]?.body).toEqual({ values: { remind: 0 }, timeZone: zone }));

  cleanup();
  await openAddress(`/calendar?block=${outreach.id}&on=2026-12-16`);
  await screen.findByRole("dialog", { name: "Outreach" });
  await waitFor(() => expect(notesBox().textContent).toBe("Warm intros first"));
});
