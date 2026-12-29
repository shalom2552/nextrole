import {
  applicationType,
  changeToast,
  contactType,
  copy,
  defaultListState,
  emptyEntityValues,
  interactionType,
  optionLists,
  organizationType,
  reminderOf,
  type SavedView,
  taskType,
} from "@nextrole/shared";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { testCustomField } from "../custom-fields/fake-api";
import { api, openAddress, resetPage, serve, toastOf } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi, testView } from "../views/fake-api";

const contact = testRecord(10, { ...emptyEntityValues(contactType), name: "Dana Levi" });
const organization = testRecord(11, { ...emptyEntityValues(organizationType), name: "Acme Corp" });

const interaction = (id: number, occurredAt: string, kind = "call", direction = "outgoing") =>
  testRecord(id, { ...emptyEntityValues(interactionType), occurredAt, kind, direction, contacts: [contact.id], applications: [], organizations: [] });

const deadline = testCustomField(71, { entityType: "applications", label: "Deadline", kind: "date", time: false, showOnCalendar: true });

const application = (id: number, values: Record<string, unknown>) => testRecord(id, { ...emptyEntityValues(applicationType), organization: organization.id, ...values });

const task = (id: number, title: string, day: unknown, state = "open") => testRecord(id, { ...emptyEntityValues(taskType), title, day, state });

let views: ReturnType<typeof fakeViewsApi>;
const restores: (() => void)[] = [];

function serveType(slug: string, records: ReturnType<typeof testRecord>[], saved: SavedView[] = [], customFields: ReturnType<typeof testCustomField>[] = []) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette) });
  views = fakeViewsApi(structuredClone(saved), lists.fetch);
  serve(
    {
      records: {
        contacts: [structuredClone(contact)],
        organizations: [structuredClone(organization)],
        [slug]: structuredClone(records),
      },
      fallback: (url, init) => views.fetch(url, init),
    },
    customFields,
  );
}

function aimAt(target: () => HTMLElement) {
  const before = Object.getOwnPropertyDescriptor(document, "elementFromPoint");
  Object.defineProperty(document, "elementFromPoint", { configurable: true, value: () => target() });
  restores.push(() => {
    if (before) Object.defineProperty(document, "elementFromPoint", before);
    else Reflect.deleteProperty(document, "elementFromPoint");
  });
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2026-12-10T10:00:00.000Z"), toFake: ["Date"] });
});

afterEach(() => {
  for (const restore of restores.splice(0)) restore();
  vi.useRealTimers();
  resetPage();
});

test("Interactions switches to Calendar view and navigates months", async () => {
  const dec8 = interaction(1, "2026-12-08T14:00:00.000Z");
  const jan5 = interaction(2, "2027-01-05T09:30:00.000Z");
  serveType("interactions", [dec8, jan5]);

  await openAddress("/interactions");
  await screen.findByRole("heading", { level: 1, name: interactionType.labels.title.many });

  fireEvent.click(await screen.findByRole("radio", { name: copy.lists.viewType.calendar }));
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();

  const dec8Cell = screen.getByRole("group", { name: "Tuesday, December 8" });
  expect(within(dec8Cell).getByRole("button", { name: /Dana Levi/ })).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: copy.calendar.nextMonth }));
  expect(await screen.findByRole("region", { name: "January 2027" })).toBeDefined();
  expect(within(screen.getByRole("group", { name: "Tuesday, January 5" })).getByRole("button", { name: /Dana Levi/ })).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: copy.common.when.today }));
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();
});

test("Interactions switches between Day, Week and Month and saves the calendar mode in a view", async () => {
  serveType("interactions", [interaction(1, "2026-12-08T14:00:00.000Z")]);

  await openAddress("/interactions?type=calendar");
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();

  const modeSwitch = screen.getByRole("radiogroup", { name: copy.calendar.view });
  expect(
    within(modeSwitch)
      .getAllByRole("radio")
      .map((radio) => radio.textContent),
  ).toEqual([copy.calendar.dayView, copy.calendar.weekView, copy.calendar.monthView]);

  fireEvent.click(within(modeSwitch).getByRole("radio", { name: copy.calendar.weekView }));
  expect(await screen.findByRole("region", { name: copy.calendar.weekOf("Dec 7") })).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: copy.lists.views.saveAs }));
  await waitFor(() => expect(views.views).toHaveLength(1));
  expect(views.views[0]?.state).toMatchObject({ viewType: "calendar", calendarField: null, calendarMode: "week" });
});

test("dragging an Interaction chip in Month view reschedules it to the drop day and offers Undo", async () => {
  serveType("interactions", [interaction(1, "2026-12-08T14:00:00.000Z")]);

  await openAddress("/interactions?type=calendar");
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();

  const chip = within(screen.getByRole("group", { name: "Tuesday, December 8" })).getByRole("button", { name: /Dana Levi/ });
  aimAt(() => screen.getByRole("group", { name: "Friday, December 11" }));

  fireEvent.pointerDown(chip, { pointerId: 1, pointerType: "mouse", isPrimary: true, button: 0, clientX: 10, clientY: 10 });
  fireEvent.pointerMove(window, { pointerId: 1, pointerType: "mouse", clientX: 300, clientY: 40 });
  fireEvent.pointerUp(window, { pointerId: 1, clientX: 300, clientY: 40 });

  await waitFor(() =>
    expect(api.writes.filter((write) => write.method === "PATCH" && write.url.startsWith("/api/entities/interactions/"))).toEqual([
      { method: "PATCH", url: `/api/entities/interactions/${testId(1)}`, body: { occurredAt: "2026-12-11T14:00:00.000Z" } },
    ]),
  );
  const toast = toastOf(await screen.findByText(changeToast({ kind: "moved", thing: interactionType.labels }) as string));
  expect(within(toast).getByRole("button", { name: copy.common.undo })).toBeDefined();
});

test("Applications switches date fields in Display, hides Day/Week for day-only Deadline, shows undated count, and opens a day popover on click", async () => {
  const dated = application(1, { [deadline.id]: "2026-12-12" });
  const undated = application(2, {});
  serveType("applications", [dated, undated], [], [deadline]);

  await openAddress("/applications?type=calendar");
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();
  expect(screen.getByRole("radiogroup", { name: copy.calendar.view })).toBeDefined();

  fireEvent.click(screen.getByRole("button", { name: copy.lists.display.title }));
  const panel = await screen.findByRole("menu", { name: copy.lists.display.title });
  expect(within(panel).queryByText(copy.lists.display.sort)).toBeNull();
  expect(within(panel).queryByText(copy.lists.display.group)).toBeNull();

  fireEvent.click(within(panel).getByRole("menuitem", { name: copy.lists.display.dateFieldBy(copy.terms.followUp.title.one) }));
  fireEvent.click(await screen.findByRole("menuitemradio", { name: "Deadline" }));

  await waitFor(() => expect(screen.queryByRole("radiogroup", { name: copy.calendar.view })).toBeNull());
  const dec12 = screen.getByRole("group", { name: "Saturday, December 12" });
  expect(within(dec12).getByRole("button", { name: /Acme Corp/ })).toBeDefined();
  expect(document.querySelector("[data-slot=hidden-count]")?.textContent).toBe(copy.lists.display.undated(1));

  fireEvent.click(within(dec12).getByRole("button", { name: "Saturday, December 12" }));
  const dayPopover = await screen.findByRole("dialog", { name: "Saturday, December 12" });
  expect(within(dayPopover).getByRole("link", { name: "Acme Corp" })).toBeDefined();
  expect(
    within(dayPopover)
      .getByRole("link", { name: copy.records.page.new(applicationType.labels) })
      .getAttribute("href"),
  ).toContain(`${deadline.id}=2026-12-12`);

  fireEvent.keyDown(dayPopover, { key: "Escape" });
  fireEvent.click(screen.getByRole("button", { name: copy.lists.views.saveAs }));
  await waitFor(() => expect(views.views).toHaveLength(1));
  expect(views.views[0]?.state).toMatchObject({ viewType: "calendar", calendarField: deadline.id, calendarMode: "month" });
});

test("Organizations offers Calendar view only once a custom date field exists", async () => {
  serveType("organizations", [organization]);
  await openAddress("/organizations");
  await screen.findByRole("heading", { level: 1, name: organizationType.labels.title.many });
  expect(screen.queryByRole("radio", { name: copy.lists.viewType.calendar })).toBeNull();

  resetPage();
  const founded = testCustomField(72, { entityType: "organizations", label: "Founded", kind: "date", time: false });
  serveType("organizations", [testRecord(12, { ...emptyEntityValues(organizationType), name: "Beta", [founded.id]: "2026-12-15" })], [], [founded]);
  await openAddress("/organizations");
  fireEvent.click(await screen.findByRole("radio", { name: copy.lists.viewType.calendar }));
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();
  expect(within(screen.getByRole("group", { name: "Tuesday, December 15" })).getByRole("button", { name: /Beta/ })).toBeDefined();
});

test("a search with no match says so and offers to clear it", async () => {
  serveType("interactions", [interaction(1, "2026-12-08T14:00:00.000Z")]);
  await openAddress("/interactions?type=calendar&q=zzznothing");
  await screen.findByText(copy.lists.empty.noMatches);
  fireEvent.click(screen.getByText(copy.lists.empty.clear("search")));
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();
});

test("opening a day keeps the saved view clean and the keyboard's place, there and back", async () => {
  const saved = testView(1, { name: "Talks", entityType: "interactions", state: { ...defaultListState(interactionType), viewType: "calendar", calendarMode: "month" } });
  serveType("interactions", [interaction(1, "2026-12-08T14:00:00.000Z")], [saved]);
  await openAddress(`/interactions?view=${saved.id}`);
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();

  const date = within(screen.getByRole("group", { name: "Tuesday, December 8" })).getByRole("button", { name: "Tuesday, December 8" });
  date.focus();
  fireEvent.click(date);
  expect(await screen.findByRole("region", { name: "Tuesday, December 8" })).toBeDefined();
  await waitFor(() => expect(document.activeElement?.getAttribute("data-slot")).toBe("calendar-day-summary"));
  expect(screen.getByRole("radio", { name: copy.calendar.dayView }).getAttribute("aria-checked")).toBe("true");
  expect(screen.queryByRole("button", { name: copy.lists.views.saveAs })).toBeNull();
  expect(views.views[0]?.state.calendarMode).toBe("month");

  window.history.back();
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();
  await waitFor(() => expect(document.activeElement?.getAttribute("aria-label")).toBe("Tuesday, December 8"));
});

test("after opening a day, picking Month shows the month again", async () => {
  serveType("interactions", [interaction(1, "2026-12-08T14:00:00.000Z")]);
  await openAddress("/interactions?type=calendar&day=2026-12-08&drilled=true");
  expect(await screen.findByRole("region", { name: "Tuesday, December 8" })).toBeDefined();
  fireEvent.click(screen.getByRole("radio", { name: copy.calendar.monthView }));
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();
});

test("a saved Calendar view restores its date field and mode when opened", async () => {
  const saved = testView(1, {
    name: "Deadlines",
    entityType: "applications",
    state: { ...defaultListState(applicationType), viewType: "calendar", calendarField: deadline.id, calendarMode: "month" },
  });
  serveType("applications", [application(1, { [deadline.id]: "2026-12-12" })], [saved], [deadline]);

  await openAddress(`/applications?view=${saved.id}`);
  expect(await screen.findByRole("region", { name: "December 2026" })).toBeDefined();
  expect(within(screen.getByRole("group", { name: "Saturday, December 12" })).getByRole("button", { name: /Acme Corp/ })).toBeDefined();
});

test("Tasks in Calendar view show timed tasks and allow ticking directly", async () => {
  const timedTask = task(1, "Prep system design", reminderOf({ at: "2026-12-10T14:00:00.000Z", timed: true }, "never"));
  serveType("tasks", [timedTask]);

  await openAddress("/tasks?type=calendar&mode=day");
  expect(await screen.findByRole("region", { name: /December 10/ })).toBeDefined();
  expect(screen.getByRole("button", { name: /Prep system design/ })).toBeDefined();

  const tick = screen.getByRole("checkbox", { name: /Prep system design/ });
  fireEvent.click(tick);
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith(expect.stringContaining(`/api/entities/tasks/${testId(1)}`), expect.objectContaining({ method: "PATCH" })));
});
