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
import { act, createEvent, fireEvent, screen, waitFor, within } from "@testing-library/react";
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
const outreach = routineOf(90, { name: "Outreach", color: null, start: "09:00", end: "10:00", days: [1, 3] });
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
  expect(pieceOn("Monday").hasAttribute("data-routine")).toBe(false);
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
    expect(routineWrites()).toEqual([{ method: "POST", url: "/api/routine", body: { values: { name: "Reading", color: null, start: "10:00", end: "11:00", days: [3, 5] }, timeZone: zone } }]),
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
  const single = routineOf(91, { name: "Review", color: null, start: "16:00", end: "17:00", days: [5] });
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
    ...routineStart({ name: "Outreach", color: null, start: "09:00", end: "10:00", days: [3] }, "2026-12-09", zone),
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

test("below xl the toolbar's Routine and Goals switch shows the Goals in place of the week, with show=goals in the address; each Goal that is on shows this week's count", async () => {
  goals.week.counts.applied = 4;
  goals.ticks.push({ goalId: "gym", day: "2026-12-08" });
  await openPlanner();
  fireEvent.click(screen.getByRole("radio", { name: copy.goals.title }));

  await waitFor(() => expect(window.location.search).toBe("?show=goals"));
  const region = await goalsRegion();
  expect(await within(region).findByText(copy.goals.of(4, 10))).toBeDefined();
  expect(within(region).getByText(copy.goals.of(0, 20))).toBeDefined();
  expect(await within(region).findByText(copy.goals.of(1, 3))).toBeDefined();
  expect(within(region).getByRole("switch", { name: copy.goals.callsHeld }).getAttribute("aria-checked")).toBe("false");
  expect(document.querySelector("[data-slot=calendar-grid]")).toBeNull();

  fireEvent.click(screen.getByRole("radio", { name: copy.planner.routine }));
  await waitFor(() => expect(window.location.search).toBe(""));
  await waitFor(() => expect(pieces()).toHaveLength(2));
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

test("plus and minus on a Goal you count change its count at once, one write each, with no toast", async () => {
  await openAddress("/planner?show=goals");
  const region = await goalsRegion();
  const plus = await within(region).findByRole("button", { name: copy.goals.more("Gym") });
  expect(
    within(region)
      .getByRole("button", { name: copy.goals.fewer("Gym") })
      .getAttribute("aria-disabled"),
  ).toBe("true");
  expect(within(region).queryByRole("button", { name: copy.goals.more(copy.goals.applied) })).toBeNull();

  fireEvent.click(plus);
  expect(within(region).getByText(copy.goals.of(1, 3))).toBeDefined();
  await waitFor(() => expect(goals.ticks).toHaveLength(1));
  fireEvent.click(within(region).getByRole("button", { name: copy.goals.fewer("Gym") }));
  await waitFor(() => expect(goals.ticks).toHaveLength(0));
  await waitFor(() => expect(within(region).getByText(copy.goals.of(0, 3))).toBeDefined());
  const fewer = within(region).getByRole("button", { name: copy.goals.fewer("Gym") });
  expect(fewer).toHaveProperty("disabled", false);
  fireEvent.click(fewer);
  await act(async () => {});
  expect(goals.writes.map((write) => write.method)).toEqual(["POST", "DELETE"]);
  expect(screen.queryByRole("button", { name: copy.app.undo.button })).toBeNull();
});

test("two quick presses of plus count two", async () => {
  await openAddress("/planner?show=goals");
  const region = await goalsRegion();
  const plus = await within(region).findByRole("button", { name: copy.goals.more("Gym") });

  act(() => {
    plus.click();
    plus.click();
  });

  expect(within(region).getByText(copy.goals.of(2, 3))).toBeDefined();
  await waitFor(() => expect(goals.ticks).toHaveLength(2));
});

test("a counted Goal's switch and weekly number save in place, and its count shows once it is on", async () => {
  await openAddress("/planner?show=goals");
  const region = await goalsRegion();
  const people = settingDefinitions[goalNumberKey("peopleAdded")].label;
  expect(within(region).queryByRole("textbox", { name: people })).toBeNull();

  fireEvent.click(await within(region).findByRole("switch", { name: copy.goals.peopleAdded }));
  await waitFor(() => expect(stored[goalOnKey("peopleAdded")]).toBe(true));
  expect(await within(region).findByRole("textbox", { name: people })).toBeDefined();
  expect(await within(region).findByText(copy.goals.of(0, 5))).toBeDefined();

  const box = within(region).getByRole("textbox", { name: settingDefinitions[goalNumberKey("applied")].label }) as HTMLTextAreaElement;
  box.focus();
  fireEvent.change(box, { target: { value: "12" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(stored[goalNumberKey("applied")]).toBe(12));
  expect(await within(region).findByText(copy.goals.of(0, 12))).toBeDefined();
});

test("from xl the Goals are the page's right panel with no switch, and an open Block takes the panel's place until it closes", async () => {
  await onWide(async () => {
    await openPlanner();
    const aside = await screen.findByRole("complementary", { name: copy.goals.title });
    expect(await within(aside).findByRole("switch", { name: "Gym" })).toBeDefined();
    expect(screen.queryByRole("radio", { name: copy.goals.title })).toBeNull();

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

test("on a phone a tap on a Block opens its sheet and Back closes it; New Block adds on the picked weekday", async () => {
  await onPhone(async () => {
    await openPlanner();
    fireEvent.click(pieceOn("Wednesday"));
    expect(await screen.findByRole("dialog", { name: "Outreach" })).toBeDefined();
    act(() => window.history.back());
    await waitFor(() => expect(`${window.location.pathname}${window.location.search}`).toBe("/planner"));
    await waitFor(() => expect(pieceOn("Wednesday").dataset.selected).toBeUndefined());

    pickTab(/^Friday/);
    await waitFor(() => expect(shownColumns()).toEqual(["Friday"]));
    fireEvent.click(screen.getByRole("button", { name: copy.records.page.new(copy.terms.block), hidden: true }));
    await screen.findByRole("textbox", { name: copy.records.blocks.name });
    expect(within(panel()).getByRole("button", { name: "Friday" }).getAttribute("aria-pressed")).toBe("true");
    expect(within(panel()).getByRole("button", { name: "Wednesday" }).getAttribute("aria-pressed")).toBe("false");
  });
});

test("on a phone a Block opened by its address shows on one of its own weekdays", async () => {
  const review = routineOf(91, { name: "Review", color: null, start: "16:00", end: "17:00", days: [5] });
  setup([outreach, review]);
  await onPhone(async () => {
    await openAddress(`/planner?block=${review.id}`);
    expect(await screen.findByRole("dialog", { name: "Review" })).toBeDefined();
    await waitFor(() => expect(shownColumns()).toEqual(["Friday"]));
  });
});
