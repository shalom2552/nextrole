import { copy, type DatedItem, daysAfter } from "@nextrole/shared";
import { fireEvent, render, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { WithQueries } from "../test-queries";
import { Calendar, type CalendarEdits, type CalendarGlance, type CalendarProps } from "./Calendar";

const days = Array.from({ length: 7 }, (_, index) => daysAfter("2026-12-07", index));
const block = (id: string, start: string, end: string): DatedItem => ({ type: "blocks", id, title: id, field: "start", day: start.slice(0, 10), at: start, end, color: null });
const monday = block("Monday", "2026-12-07T09:00:00.000Z", "2026-12-07T10:00:00.000Z");
const wednesday = block("Wednesday", "2026-12-09T09:00:00.000Z", "2026-12-09T10:00:00.000Z");

const labelOf = vi.fn((item: DatedItem) => item.title);
const nothing = () => {};
const lift = () => nothing;
const keep = () => false;

const props = (more: Partial<CalendarProps & CalendarEdits> = {}): CalendarProps & CalendarEdits => ({
  days,
  items: [monday, wednesday],
  more: {},
  timeZone: "UTC",
  today: "2026-12-01",
  hours: { from: 480, to: 1320 },
  snap: 15,
  selected: null,
  draft: null,
  busy: false,
  labelOf,
  onOpen: nothing,
  onDraft: nothing,
  onPlace: () => undefined,
  onLift: lift,
  onDelete: keep,
  head: { openMore: nothing, openTasks: nothing, look: "names" },
  ...more,
});

const drawn = () => labelOf.mock.calls.map(([item]) => item.title);

beforeEach(() => {
  vi.stubGlobal("fetch", async () => Response.json([]));
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  labelOf.mockClear();
});

test("choosing a Block or moving one draws again only the day columns that change", () => {
  const shown = render(<Calendar {...props()} />, { wrapper: WithQueries });
  expect(drawn().toSorted()).toEqual(["Monday", "Wednesday"]);

  labelOf.mockClear();
  shown.rerender(<Calendar {...props({ selected: monday.id })} />);
  expect(drawn()).toEqual(["Monday"]);

  labelOf.mockClear();
  const moved = { ...monday, at: "2026-12-07T11:00:00.000Z", end: "2026-12-07T12:00:00.000Z" };
  shown.rerender(<Calendar {...props({ selected: monday.id, items: [moved, wednesday] })} />);
  expect(drawn()).toEqual(["Monday"]);

  labelOf.mockClear();
  shown.rerender(<Calendar {...props({ selected: wednesday.id, items: [moved, wednesday] })} />);
  expect(drawn().toSorted()).toEqual(["Monday", "Wednesday"]);
});

test("a Block that has ended reads as past, on earlier days and earlier today, and one still to come or under way does not", () => {
  vi.useFakeTimers({ now: new Date("2026-12-09T09:30:00.000Z"), toFake: ["Date"] });
  const later = block("Later", "2026-12-09T11:00:00.000Z", "2026-12-09T12:00:00.000Z");
  const early = block("Early", "2026-12-09T07:00:00.000Z", "2026-12-09T08:00:00.000Z");
  const friday = block("Friday", "2026-12-11T09:00:00.000Z", "2026-12-11T10:00:00.000Z");
  const shown = render(<Calendar {...props({ today: "2026-12-09", items: [monday, early, wednesday, later, friday] })} />, { wrapper: WithQueries });
  const past = shown.container.querySelectorAll<HTMLElement>("[data-slot=calendar-item][data-past]");
  expect([...past].map((item) => item.title).toSorted()).toEqual(["Early", "Monday"]);
});

test("the now line sits in today's column only", () => {
  const shown = render(<Calendar {...props({ today: "2026-12-09" })} />, { wrapper: WithQueries });
  const line = shown.container.querySelector<HTMLElement>("[data-slot=calendar-now]");
  expect(line?.style.gridColumn).toBe("3 / span 1");
});

test("hours before day start and after day end are marked quiet in the grid", () => {
  const shown = render(<Calendar {...props({ hours: { from: 480, to: 1320 } })} />, { wrapper: WithQueries });
  const grid = shown.container.querySelector<HTMLElement>("[data-slot=calendar-grid]");
  expect(Number.parseFloat(grid?.style.getPropertyValue("--calendar-quiet-from") ?? "")).toBeCloseTo(33.33, 1);
  expect(Number.parseFloat(grid?.style.getPropertyValue("--calendar-quiet-to") ?? "")).toBeCloseTo(91.67, 1);
});

test("in Week and in Day one divider sets the head apart from the hours, and the head marks when hours are scrolled under it", () => {
  for (const shownDays of [days, days.slice(0, 1)]) {
    const shown = render(<Calendar {...props({ days: shownDays })} />, { wrapper: WithQueries });
    const calendar = shown.container.querySelector<HTMLElement>("[data-slot=calendar]") as HTMLElement;
    const divider = calendar.querySelectorAll("[data-slot=calendar-divider]");
    expect(divider).toHaveLength(1);
    expect(divider[0]?.previousElementSibling?.getAttribute("data-slot")).toBe("calendar-head");
    expect(divider[0]?.nextElementSibling?.getAttribute("data-slot")).toBe("calendar-scroller");

    const scroller = calendar.querySelector<HTMLElement>("[data-slot=calendar-scroller]") as HTMLElement;
    scroller.scrollTop = 0;
    fireEvent.scroll(scroller);
    expect(calendar.hasAttribute("data-scrolled")).toBe(false);
    scroller.scrollTop = 120;
    fireEvent.scroll(scroller);
    expect(calendar.hasAttribute("data-scrolled")).toBe(true);
    shown.unmount();
  }
});

const note = (title: string): DatedItem => ({ ...monday, id: title, title, at: null, end: null, type: "notes", field: "due" });
const task = (title: string, more: Partial<DatedItem> = {}): DatedItem => ({ ...monday, id: title, title, at: null, end: null, type: "tasks", field: "day", allDay: true, ...more });

test("a day's head names it with one count of its Tasks that opens them, then two of its other all-day items and one count of the rest that opens the day; no Task names or ticks", () => {
  const items = [...["A", "B", "C", "D"].map(note), ...["Call", "Email", "Pack"].map((title) => task(title))];
  const openMore = vi.fn();
  const openTasks = vi.fn();
  const shown = render(<Calendar {...props({ items, head: { openMore, openTasks, look: "names" } })} />, { wrapper: WithQueries });
  const cell = within(shown.getByRole("group", { name: copy.calendar.allDayOf("Monday, December 7") }));
  expect(cell.getAllByRole("button", { name: /^[A-D]$/ }).map((chip) => chip.textContent)).toEqual(["A", "B"]);
  expect(cell.queryByRole("checkbox")).toBeNull();
  expect(cell.queryByRole("button", { name: "Call" })).toBeNull();

  const rest = cell.getByRole("button", { name: copy.calendar.more(2) });
  expect(rest.textContent).toBe("+2");
  fireEvent.click(rest);
  expect(openMore).toHaveBeenCalledWith("2026-12-07", rest, false);

  const tasks = cell.getByRole("button", { name: copy.calendar.openTasks(3, 0) });
  expect(tasks.textContent).toBe(`3 ${copy.terms.task.title.many}`);
  fireEvent.click(tasks);
  expect(openTasks).toHaveBeenCalledWith("2026-12-07", tasks, false);
  expect(shown.getByRole("group", { name: copy.calendar.allDayOf("Tuesday, December 8") }).querySelector("[data-slot=calendar-head-tasks]")).toBeNull();
});

test("the Tasks count reads overdue when an open one is from before today, counts a repeating Task's day ahead as open, and with all done counts them done", () => {
  const items = [task("Filed", { done: true }), task("Late"), { ...task("Stretch", { ahead: true }), day: "2026-12-10" }, { ...task("Sent", { done: true }), day: "2026-12-08" }];
  const shown = render(<Calendar {...props({ today: "2026-12-09", items })} />, { wrapper: WithQueries });
  const count = (day: string, name: string) => within(shown.getByRole("group", { name: copy.calendar.allDayOf(day) })).getByRole("button", { name });
  expect(count("Monday, December 7", copy.calendar.openTasks(1, 1)).className).toContain("text-overdue");
  expect(count("Tuesday, December 8", copy.calendar.doneTasks(1)).className).toContain("text-faint");
  expect(count("Thursday, December 10", copy.calendar.openTasks(1, 0)).className).toContain("text-muted-foreground");
});

test("in Week a day's date opens that day; in Day view the date is no button", () => {
  const openDay = vi.fn();
  const week = render(<Calendar {...props({ head: { openDay, openMore: nothing, openTasks: nothing, look: "names" } })} />, { wrapper: WithQueries });
  fireEvent.click(week.getByRole("button", { name: "Wednesday, December 9" }));
  expect(openDay).toHaveBeenCalledWith("2026-12-09");
  week.unmount();

  const day = render(<Calendar {...props({ days: days.slice(0, 1) })} />, { wrapper: WithQueries });
  expect(day.queryByRole("button", { name: "Monday, December 7" })).toBeNull();
  expect(day.container.querySelector("[data-slot=calendar-day-head]")?.textContent).toContain("7");
});

test("counted, each day shows one count of its all-day items instead of names, opening the day", () => {
  const openMore = vi.fn();
  const items = [note("A"), task("Call"), task("Filed", { done: true })];
  const shown = render(<Calendar {...props({ items, head: { openMore, openTasks: nothing, look: "counts" } })} />, { wrapper: WithQueries });
  const cell = within(shown.getByRole("group", { name: copy.calendar.allDayOf("Monday, December 7") }));
  const count = cell.getByRole("button", { name: `${copy.calendar.openTasks(1, 0)}, ${copy.calendar.allDayItems(1)}` });
  expect(count.textContent).toBe("2");
  expect(cell.queryByRole("checkbox")).toBeNull();
  expect(cell.queryByRole("button", { name: copy.records.tasks.add })).toBeNull();
  fireEvent.click(count);
  expect(openMore).toHaveBeenCalledWith("2026-12-07", count, false);
  expect(within(shown.getByRole("group", { name: copy.calendar.allDayOf("Tuesday, December 8") })).queryByRole("button")).toBeNull();
});

test("the grid opens with Day Starts at the top and keeps where it was scrolled when the week changes", () => {
  const hourHeight = 40;
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.slot === "calendar-grid" ? 24 * hourHeight : 0;
  });
  const shown = render(<Calendar {...props({ hours: { from: 480, to: 1320 } })} />, { wrapper: WithQueries });
  const scroller = shown.container.querySelector<HTMLElement>("[data-slot=calendar-scroller]") as HTMLElement;
  expect(scroller.scrollTop).toBe(8 * hourHeight);

  const nextWeek = days.map((day) => daysAfter(day, 7));
  shown.rerender(<Calendar {...props({ days: nextWeek, hours: { from: 480, to: 1320 } })} />);
  expect(scroller.scrollTop).toBe(8 * hourHeight);

  scroller.scrollTop = 600;
  fireEvent.scroll(scroller);
  shown.rerender(<Calendar {...props({ hours: { from: 480, to: 1320 } })} />);
  expect(scroller.scrollTop).toBe(600);
});

const weekAfter = days.map((day) => daysAfter(day, 7));
const weekBefore = days.map((day) => daysAfter(day, -7));
const following = block("Following", "2026-12-15T09:00:00.000Z", "2026-12-15T10:00:00.000Z");
const besides = { previous: { days: weekBefore, items: [], more: {}, busy: true }, next: { days: weekAfter, items: [following], more: {}, busy: false } };

test("the weeks before and after are drawn beside the week with their own items, inert and hidden from screen readers", () => {
  const shown = render(<Calendar {...props({ ...besides, today: "2026-12-15" })} />, { wrapper: WithQueries });

  const panes = [...shown.container.querySelectorAll<HTMLElement>("[data-step]")];
  expect(panes.filter((pane) => pane.dataset.step !== "0").every((pane) => pane.hasAttribute("inert") && pane.getAttribute("aria-hidden") === "true")).toBe(true);
  expect(panes.filter((pane) => pane.dataset.step === "0").some((pane) => pane.hasAttribute("inert"))).toBe(false);
  expect(shown.getAllByRole("group").map((group) => group.getAttribute("aria-label"))).not.toContain("Tuesday, December 15");
  expect(shown.queryByRole("button", { name: "Following" })).toBeNull();
  expect(shown.getByRole("button", { name: "Following", hidden: true }).closest("[inert]")).not.toBeNull();
  expect(shown.container.querySelector("[data-slot=calendar-now]")?.closest("[inert]")).not.toBeNull();
  expect(shown.container.querySelector("[data-today]")?.closest("[inert]")).not.toBeNull();
});

test("a week beside that is still loading shows its days with loading marks, and the shown week does not say it is loading", () => {
  const shown = render(<Calendar {...props(besides)} />, { wrapper: WithQueries });
  const before = [...shown.container.querySelectorAll<HTMLElement>("[data-step='-1']")];

  expect(before.flatMap((pane) => [...pane.querySelectorAll("fieldset[data-day]")]).length).toBe(7);
  expect(before.some((pane) => pane.querySelector("[data-slot=skeleton]"))).toBe(true);
  expect(shown.getByRole("region").getAttribute("aria-busy")).toBe("false");
  expect(shown.queryByRole("status")).toBeNull();
});

test("a click or a drag on a week beside starts no draft, and Delete moves focus only within the shown week", () => {
  const onDraft = vi.fn();
  const shown = render(<Calendar {...props({ ...besides, onDraft, onDelete: () => true })} />, { wrapper: WithQueries });
  const column = (day: string) => shown.container.querySelector(`fieldset[data-day="${day}"]`) as HTMLElement;
  HTMLElement.prototype.setPointerCapture = () => {};

  fireEvent.click(column("2026-12-15"));
  fireEvent.pointerDown(column("2026-12-16"), { pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: 10, clientY: 80 });
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 80 });
  expect(onDraft).not.toHaveBeenCalled();

  fireEvent.click(column("2026-12-08"));
  expect(onDraft).toHaveBeenCalledTimes(1);

  fireEvent.pointerDown(column("2026-12-08"), { pointerId: 2, pointerType: "mouse", isPrimary: true, button: 0, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(window, { pointerId: 2, clientX: 10, clientY: 80 });
  fireEvent.pointerUp(window, { pointerId: 2, clientX: 10, clientY: 80 });
  expect(onDraft).toHaveBeenCalledTimes(2);

  const wednesdayButton = shown.getByRole("button", { name: "Wednesday" });
  wednesdayButton.focus();
  fireEvent.keyDown(wednesdayButton, { key: "Delete" });
  expect(document.activeElement).toBe(shown.getByRole("button", { name: "Monday" }));
  Reflect.deleteProperty(HTMLElement.prototype, "setPointerCapture");
});

test("while the week slides a click or a drag starts no draft and moves no Block; once it lands they work again", () => {
  const onDraft = vi.fn();
  const onLift = vi.fn(() => nothing);
  const shown = render(
    <div data-paging="">
      <Calendar {...props({ onDraft, onLift })} />
    </div>,
    { wrapper: WithQueries },
  );
  const column = shown.container.querySelector('fieldset[data-day="2026-12-08"]') as HTMLElement;
  const drag = (target: Element, pointerId: number) => {
    fireEvent.pointerDown(target, { pointerId, pointerType: "mouse", isPrimary: true, button: 0, clientX: 10, clientY: 10 });
    fireEvent.pointerMove(window, { pointerId, clientX: 10, clientY: 80 });
    fireEvent.pointerUp(window, { pointerId, clientX: 10, clientY: 80 });
  };
  HTMLElement.prototype.setPointerCapture = () => {};

  fireEvent.click(column);
  drag(column, 1);
  drag(shown.getByRole("button", { name: "Monday" }), 2);
  expect(onDraft).not.toHaveBeenCalled();
  expect(onLift).not.toHaveBeenCalled();

  shown.container.firstElementChild?.removeAttribute("data-paging");
  fireEvent.click(column);
  drag(column, 3);
  drag(shown.getByRole("button", { name: "Monday" }), 4);
  expect(onDraft).toHaveBeenCalledTimes(2);
  expect(onLift).toHaveBeenCalledTimes(2);
  Reflect.deleteProperty(HTMLElement.prototype, "setPointerCapture");
});

test("a tap on a chosen Block's handle opens the Block and resizes nothing; a drag from the handle lifts it", async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  const onOpen = vi.fn();
  const onDraft = vi.fn();
  const onLift = vi.fn(() => nothing);
  const shown = render(<Calendar {...props({ selected: monday.id, onOpen, onDraft, onLift })} />, { wrapper: WithQueries });
  const handle = shown.container.querySelector(`[data-slot=calendar-handle][data-item-id="${monday.id}"]`) as HTMLElement;
  HTMLElement.prototype.setPointerCapture = () => {};

  fireEvent.pointerDown(handle, { pointerId: 1, pointerType: "touch", isPrimary: true, button: 0, clientX: 10, clientY: 10 });
  fireEvent.pointerUp(window, { pointerId: 1, pointerType: "touch", clientX: 10, clientY: 10 });
  fireEvent.click(handle);
  expect(onLift).not.toHaveBeenCalled();
  expect(onDraft).not.toHaveBeenCalled();
  expect(onOpen).toHaveBeenCalledWith(monday, shown.getByRole("button", { name: "Monday" }));

  fireEvent.pointerDown(handle, { pointerId: 2, pointerType: "touch", isPrimary: true, button: 0, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(window, { pointerId: 2, pointerType: "touch", clientX: 10, clientY: 40 });
  expect(onLift).toHaveBeenCalledTimes(1);
  fireEvent.pointerUp(window, { pointerId: 2, pointerType: "touch", clientX: 10, clientY: 40 });
  Reflect.deleteProperty(HTMLElement.prototype, "setPointerCapture");
});

test("after a touch drag leaves a Block held, a tap on another Block opens that one at once", async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  const onOpen = vi.fn();
  const shown = render(<Calendar {...props({ selected: monday.id, onOpen, onLift: vi.fn(() => nothing), onPlace: vi.fn(() => undefined) })} />, { wrapper: WithQueries });
  const handle = shown.container.querySelector(`[data-slot=calendar-handle][data-item-id="${monday.id}"]`) as HTMLElement;
  HTMLElement.prototype.setPointerCapture = () => {};
  fireEvent.pointerDown(handle, { pointerId: 1, pointerType: "touch", isPrimary: true, button: 0, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(window, { pointerId: 1, pointerType: "touch", clientX: 10, clientY: 40 });
  fireEvent.pointerUp(window, { pointerId: 1, pointerType: "touch", clientX: 10, clientY: 40 });

  const other = shown.getByRole("button", { name: "Wednesday" });
  fireEvent.pointerDown(other, { pointerId: 2, pointerType: "touch", isPrimary: true, button: 0, clientX: 300, clientY: 10 });
  fireEvent.pointerUp(window, { pointerId: 2, pointerType: "touch", clientX: 300, clientY: 10 });
  fireEvent.click(other);
  expect(onOpen).toHaveBeenCalledWith(wednesday, other);
  Reflect.deleteProperty(HTMLElement.prototype, "setPointerCapture");
});

const glanced = (glance: Partial<CalendarGlance> = {}): CalendarProps => ({
  days: ["2026-12-09"],
  items: [wednesday],
  more: {},
  busy: false,
  timeZone: "UTC",
  today: "2026-12-09",
  hours: { from: 480, to: 1320 },
  selected: null,
  labelOf,
  onOpen: nothing,
  glance: { opens: 600, scrolls: true, onEmpty: vi.fn(), ...glance },
});

test("a glance draws the day's hours with no head band, opening at the minute it is given", () => {
  const hourHeight = 40;
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.slot === "calendar-grid" ? 24 * hourHeight : 0;
  });
  const shown = render(<Calendar {...glanced()} />, { wrapper: WithQueries });

  expect(shown.container.querySelector("[data-slot=calendar-head]")).toBeNull();
  expect(shown.container.querySelector("[data-slot=calendar-divider]")).toBeNull();
  expect(shown.getByRole("button", { name: "Wednesday" })).toBeDefined();
  expect(shown.container.querySelector<HTMLElement>("[data-slot=calendar-scroller]")?.scrollTop).toBe(10 * hourHeight);
});

test("a glance is read-only: a press on empty time opens the day, a drag moves or makes nothing, and Delete removes nothing", async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  const onEmpty = vi.fn();
  const onOpen = vi.fn();
  const shown = render(<Calendar {...glanced({ onEmpty })} onOpen={onOpen} />, { wrapper: WithQueries });
  const column = shown.container.querySelector('fieldset[data-day="2026-12-09"]') as HTMLElement;
  HTMLElement.prototype.setPointerCapture = () => {};

  fireEvent.click(column);
  expect(onEmpty).toHaveBeenCalledWith("2026-12-09");

  const button = shown.getByRole("button", { name: "Wednesday" });
  fireEvent.pointerDown(button, { pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(window, { pointerId: 1, clientX: 10, clientY: 80 });
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 10, clientY: 80 });
  expect(shown.container.querySelector("[data-slot=calendar-ghost]")).toBeNull();
  expect(button.hasAttribute("data-dragged")).toBe(false);

  fireEvent.keyDown(button, { key: "Delete" });
  expect(shown.getByRole("button", { name: "Wednesday" })).toBe(button);
  fireEvent.click(button);
  expect(onOpen).toHaveBeenCalledWith(wednesday, button);
  expect(onEmpty).toHaveBeenCalledTimes(1);
  Reflect.deleteProperty(HTMLElement.prototype, "setPointerCapture");
});

test("a glance that does not scroll keeps its hours from scrolling inside it", () => {
  const shown = render(<Calendar {...glanced({ scrolls: false })} />, { wrapper: WithQueries });
  expect(shown.container.querySelector("[data-slot=calendar-scroller]")?.className).toContain("overflow-y-hidden");
  shown.rerender(<Calendar {...glanced({ scrolls: true })} />);
  expect(shown.container.querySelector("[data-slot=calendar-scroller]")?.className).toContain("overflow-y-auto");
});

test("a glance that fits draws Day Starts to Day Ends in its height with no inner scroll, widened to whole hours around an item outside them", () => {
  const hourHeight = 40;
  vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.slot === "calendar-grid" ? 24 * hourHeight : 0;
  });
  const shown = render(<Calendar {...glanced({ scrolls: false, fits: true })} />, { wrapper: WithQueries });
  const calendar = shown.container.querySelector<HTMLElement>("[data-slot=calendar]") as HTMLElement;
  const scroller = shown.container.querySelector<HTMLElement>("[data-slot=calendar-scroller]") as HTMLElement;
  expect(calendar.hasAttribute("data-fits")).toBe(true);
  expect(calendar.style.getPropertyValue("--calendar-hours-shown")).toBe("14");
  expect(scroller.scrollTop).toBe(8 * hourHeight);
  expect(scroller.className).toContain("overflow-y-hidden");

  const early = block("Early", "2026-12-09T06:30:00.000Z", "2026-12-09T07:00:00.000Z");
  const late = block("Late", "2026-12-09T22:00:00.000Z", "2026-12-09T22:45:00.000Z");
  shown.rerender(<Calendar {...glanced({ scrolls: false, fits: true })} items={[wednesday, early, late]} />);
  expect(calendar.style.getPropertyValue("--calendar-hours-shown")).toBe("17");
  expect(scroller.scrollTop).toBe(6 * hourHeight);
});
