import {
  blockType,
  blockValues,
  contactType,
  copy,
  type RecordHit,
  type SavedView,
  dayOf,
  emptyEntityValues,
  formatClockRange,
  formatDay,
  noteType,
  reminderOf,
  settingDefinitions,
  zonedWall,
} from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { acme, backend, openAddress, resetPage, setupApplications } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";
import { testView } from "../views/fake-api";
import { searchPrefixes } from "./commands";

const lena = testRecord(5, { ...emptyEntityValues(contactType), name: "Lena Hartmann" });
const mara = testRecord(6, { ...emptyEntityValues(contactType), name: "Mara Acosta" });
const tracking = testRecord(7, { ...emptyEntityValues(noteType), title: "Tracking pace" });
const ana = testRecord(8, { ...emptyEntityValues(contactType), name: "Ana Trout" });
const applied = testRecord(9, { ...emptyEntityValues(noteType), title: "Applied Labs" });
const morning = { start: "2026-12-07T09:00:00.000Z", end: "2026-12-07T10:30:00.000Z" };
const deepFocus = testRecord(10, { ...emptyEntityValues(blockType), name: "Deep focus", ...blockValues(morning) });
const reading = testRecord(11, {
  ...emptyEntityValues(blockType),
  name: "Reading hour",
  ...blockValues(morning, reminderOf({ at: morning.start, timed: true }, "weekly", { days: [1, 6] })),
  routine: true,
});
const zeds = Array.from({ length: 25 }, (_, n) => testRecord(100 + n, { ...emptyEntityValues(contactType), name: `Zed ${String(n + 1).padStart(2, "0")}` }));

const words = copy.app.commands;
const themeRows = [copy.app.settings.theme.dark, copy.app.settings.theme.light, copy.app.settings.theme.system].map(words.setTheme);
const contactsTitle = copy.terms.contact.title.many;

let settings: Record<string, unknown>;
let sent: string[];
let writes: string[];
let failSearch: boolean;
let views: SavedView[];
let textHits: Record<string, RecordHit[]>;

beforeEach(() => {
  setupApplications([backend], {
    records: {
      contacts: [structuredClone(lena), structuredClone(mara), structuredClone(ana), ...structuredClone(zeds)],
      notes: [structuredClone(tracking), structuredClone(applied)],
      interactions: [],
      blocks: [structuredClone(deepFocus), structuredClone(reading)],
    },
  });
  settings = { ...Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])), theme: "dark" };
  sent = [];
  writes = [];
  failSearch = false;
  views = [];
  textHits = {};
  const entities = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    sent.push(url);
    if (init?.method && init.method !== "GET") writes.push(url);
    if (failSearch && url.startsWith("/api/search?")) return Response.json({ message: copy.common.unexpectedError }, { status: 500 });
    if (url.startsWith("/api/views?entityType=")) return Response.json(views.filter((view) => url.endsWith(`=${view.entityType}`)));
    const extra = url.startsWith("/api/search?") ? textHits[new URLSearchParams(url.split("?")[1]).get("q") ?? ""] : undefined;
    if (extra) return Response.json([...(await (await entities(url, init)).json()), ...extra]);
    if (url === "/api/changes/undo-latest") return Response.json({ undone: { id: "change-1", label: "Renamed “Lena” to “Lena Hartmann”" } });
    if (url !== "/api/settings") return entities(url, init);
    if (init?.method === "PATCH") Object.assign(settings, JSON.parse(String(init.body)));
    return Response.json(init?.method === "PATCH" ? { data: { ...settings }, change: { id: "c1", label: "Changed Theme" } } : settings);
  });
});
afterEach(() => {
  resetPage();
  vi.restoreAllMocks();
  document.documentElement.classList.add("dark");
});

const press = (key: string, init: KeyboardEventInit = {}, target: Element = document.activeElement ?? document.body) => fireEvent.keyDown(target, { key, ...init });
const pressMenuKey = (target?: Element) => press("k", { ctrlKey: true }, target);
const pageTitle = (name: string) => screen.findByRole("heading", { level: 1, name });
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));
const path = () => window.location.pathname;
const menu = () => screen.findByRole("dialog", { name: words.title });

async function openContacts() {
  await openAddress("/contacts");
  await pageTitle(contactsTitle);
}

test("Ctrl+K opens Search or Create from a text box, Ctrl+K again keeps it open, Escape closes it, and focus goes back to the box", async () => {
  await openAddress(`/contacts/${lena.id}`);
  await pageTitle("Lena Hartmann");
  const box = screen.getByRole("textbox", { name: copy.records.fields.name });
  act(() => box.focus());

  pressMenuKey(box);
  const dialog = await menu();
  const search = within(dialog).getByRole("combobox", { name: words.title });
  await waitFor(() => expect(document.activeElement).toBe(search));

  press("c", {}, dialog);
  await settle();
  expect(path()).toBe(`/contacts/${lena.id}`);

  pressMenuKey(search);
  await settle();
  expect(screen.getByRole("dialog", { name: words.title })).toBeDefined();

  press("Escape", {}, search);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(document.activeElement).toBe(box));
});

test("Ctrl+K does nothing while another dialog is open", async () => {
  await openContacts();
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.app.notifications.title}`) }));
  const inbox = await screen.findByRole("dialog");

  pressMenuKey(inbox);
  await settle();

  expect(screen.queryByRole("dialog", { name: words.title })).toBeNull();
});

const pageBar = async (title: string) => (await pageTitle(title)).closest("header") as HTMLElement;
const sidebar = () => document.querySelector("[data-slot=sidebar]") as HTMLElement;
const openers = (region: HTMLElement) => within(region).getAllByRole("button", { name: words.title });
const bellName = expect.stringMatching(new RegExp(`^${copy.app.notifications.title}`));
const buttonNames = (region: HTMLElement) =>
  within(region)
    .getAllByRole("button")
    .map((button) => button.getAttribute("aria-label") ?? button.textContent);

test("the sidebar box opens it; on a phone the page bar has one Search or Create, before Notifications, and it opens the menu with the search box focused", async () => {
  await openContacts();
  fireEvent.click(openers(sidebar())[0] as HTMLElement);
  await menu();

  cleanup();
  vi.stubGlobal("innerWidth", 400);
  await openContacts();
  const header = await pageBar(contactsTitle);
  expect(openers(header)).toHaveLength(1);
  expect(buttonNames(header).slice(-2)).toEqual([words.title, bellName]);
  fireEvent.click(openers(header)[0] as HTMLElement);
  const sheet = await menu();
  await waitFor(() => expect(document.activeElement).toBe(within(sheet).getByRole("combobox", { name: words.title })));
});

test("on desktop the page bar's Search or Create opens the menu, and focus goes back to it on close", async () => {
  for (const [address, title] of [
    ["/", copy.app.nav.dashboard],
    [`/contacts/${lena.id}`, "Lena Hartmann"],
  ] as const) {
    await openAddress(address);
    const bar = openers(await pageBar(title))[0] as HTMLElement;
    act(() => bar.focus());

    fireEvent.click(bar);
    const dialog = await menu();
    press("Escape", {}, within(dialog).getByRole("combobox", { name: words.title }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(bar));
    cleanup();
  }
});

test("on desktop the page bar holds Back, the bar, page controls, the icon and Notifications, in that order", async () => {
  await openAddress(`/contacts/${lena.id}`);
  expect(buttonNames(await pageBar("Lena Hartmann"))).toEqual([copy.common.back, words.title, words.title, bellName]);
  cleanup();

  await openAddress("/");
  const header = await pageBar(copy.app.nav.dashboard);
  fireEvent.click(await within(header).findByRole("button", { name: copy.dashboard.edit.editDashboard }));
  await within(header).findByRole("button", { name: copy.dashboard.edit.done });

  expect(buttonNames(header)).toEqual([words.title, copy.dashboard.edit.done, words.title, bellName]);
});

test("each opener is named Search or Create and says Ctrl+K, or ⌘K on a Mac", async () => {
  await openContacts();
  const all = () => [...openers(sidebar()), ...openers(document.querySelector("header") as HTMLElement)];
  expect(all().map((opener) => opener.getAttribute("aria-keyshortcuts"))).toEqual(["Control+K", "Control+K", "Control+K"]);
  cleanup();

  Object.defineProperty(navigator, "platform", { value: "MacIntel", configurable: true });
  try {
    await openContacts();
    expect(all().map((opener) => opener.getAttribute("aria-keyshortcuts"))).toEqual(["Meta+K", "Meta+K", "Meta+K"]);
    expect(all().map((opener) => opener.querySelector("kbd")?.textContent ?? null)).toEqual(["⌘K", "⌘K", null]);
  } finally {
    Reflect.deleteProperty(navigator, "platform");
  }
});

const groupRows = (dialog: HTMLElement, name: string) => within(within(dialog).getByRole("group", { name })).getAllByRole("option");
const keyOf = (row: HTMLElement) => row.querySelector("kbd")?.textContent ?? null;
const labelOf = (row: HTMLElement) => row.textContent?.slice(0, row.textContent.length - (keyOf(row)?.length ?? 0));

test("with nothing typed it lists New, Go to and Actions, with keys on desktop and none on a phone", async () => {
  await openContacts();
  pressMenuKey();
  let dialog = await menu();

  const groups = [words.groups.new, words.groups.goTo, words.groups.actions].map((name) => within(dialog).getByRole("group", { name }));
  expect(within(dialog).getAllByRole("group")).toEqual(groups);
  const newRows = groupRows(dialog, words.groups.new);
  expect(newRows.map((row) => labelOf(row))).toContain(copy.records.page.new(copy.terms.reminder));
  const goToContacts = groupRows(dialog, words.groups.goTo).find((row) => row.textContent?.startsWith(copy.common.goTo(contactsTitle))) as HTMLElement;
  expect(keyOf(goToContacts)).toBe("C");
  expect(goToContacts.getAttribute("aria-keyshortcuts")).toBe("C");
  expect(groupRows(dialog, words.groups.actions).map((row) => labelOf(row))).toEqual([words.switchTheme, ...themeRows, copy.common.undo, copy.common.redo, copy.dashboard.edit.editDashboard]);
  expect(within(dialog).getByText(words.hints.run)).toBeDefined();

  cleanup();
  vi.stubGlobal("innerWidth", 400);
  await openContacts();
  pressMenuKey();
  dialog = await menu();
  expect(dialog.querySelector("[data-slot=command-shortcut]")).toBeNull();
  expect(
    groupRows(dialog, words.groups.goTo)
      .find((row) => row.textContent === copy.common.goTo(contactsTitle))
      ?.getAttribute("aria-keyshortcuts"),
  ).toBe("C");
  expect(within(dialog).queryByText(words.hints.run)).toBeNull();
});

test("typing keeps the rows whose label has the term, a start first, then a word start, then the rest", async () => {
  await openContacts();
  pressMenuKey();
  const dialog = await menu();

  fireEvent.change(within(dialog).getByRole("combobox", { name: words.title }), { target: { value: "o" } });

  await waitFor(() => expect(groupRows(dialog, words.groups.actions).map((row) => labelOf(row))).toEqual([...themeRows, copy.common.undo, copy.common.redo, copy.dashboard.edit.editDashboard]));
  await waitFor(() => expect(labelOf(groupRows(dialog, words.groups.new).at(-1) as HTMLElement)).toBe(copy.common.newNamed(copy.terms.task.title.one, "o")));
  const newLabels = groupRows(dialog, words.groups.new).map((row) => labelOf(row));
  expect(newLabels[0]).toBe(copy.records.page.new(copy.terms.organization));
  expect(newLabels).not.toContain(copy.records.page.new(copy.terms.reminder));
  expect(
    groupRows(dialog, words.groups.goTo)
      .map((row) => labelOf(row))
      .slice(0, 2),
  ).toEqual([words.openNotifications, copy.common.goTo(copy.terms.organization.title.many)]);
});

async function runRow(name: string) {
  pressMenuKey();
  const dialog = await menu();
  const row = within(dialog)
    .getAllByRole("option")
    .find((option) => option.textContent?.startsWith(name)) as HTMLElement;
  fireEvent.click(row);
}

test("Go to Contacts opens Contacts, by click or by arrows and Enter", async () => {
  await openAddress("/organizations");
  await pageTitle(copy.terms.organization.title.many);

  await runRow(copy.common.goTo(contactsTitle));
  await pageTitle(contactsTitle);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  pressMenuKey();
  const dialog = await menu();
  const search = within(dialog).getByRole("combobox", { name: words.title });
  fireEvent.change(search, { target: { value: "go to org" } });
  await waitFor(() => expect(groupRows(dialog, words.groups.goTo).map((row) => labelOf(row))).toEqual([copy.common.goTo(copy.terms.organization.title.many)]));
  await settled(dialog, "go to org");
  press("Enter", {}, search);
  await pageTitle(copy.terms.organization.title.many);
});

test("Go to Notifications opens Settings, Notifications", async () => {
  await openContacts();

  await runRow(copy.common.goTo(copy.common.sectionOf(copy.app.nav.settings, copy.app.settings.notifications.title)));

  expect(await screen.findByRole("heading", { name: copy.app.settings.notifications.title })).toBeDefined();
  expect(path()).toBe("/settings/notifications");
});

test("typing goals finds Go to Planner, Goals, which opens the Planner on its Goals", async () => {
  await openContacts();

  const { dialog, search } = await typeInMenu("goals");
  const goals = copy.common.goTo(copy.common.sectionOf(copy.app.nav.planner, copy.goals.title));
  await waitFor(() => expect(groupRows(dialog, words.groups.goTo).map((row) => labelOf(row))).toContain(goals));
  await settled(dialog, "goals");
  press("Enter", {}, search);

  await waitFor(() => expect(`${window.location.pathname}${window.location.search}`).toBe("/planner?show=goals"));
});

test("New Reminder opens a New Note with today's reminder", async () => {
  await openContacts();

  await runRow(copy.records.page.new(copy.terms.reminder));

  await pageTitle(copy.records.page.new(copy.terms.note));
  expect(path()).toBe("/notes/new");
  expect(new URLSearchParams(window.location.search).get("reminder")).toBe(dayOf(new Date()));
});

test("Open Notifications opens the inbox from any page", async () => {
  await openContacts();

  await runRow(words.openNotifications);

  expect(await screen.findByRole("dialog", { name: copy.app.notifications.title })).toBeDefined();
  expect(path()).toBe("/contacts");
});

test("Edit Dashboard opens the Dashboard in Edit mode from any page", async () => {
  await openContacts();

  await runRow(copy.dashboard.edit.editDashboard);

  await pageTitle(copy.app.nav.dashboard);
  expect(await screen.findByRole("button", { name: copy.dashboard.edit.done })).toBeDefined();
});

const discard = copy.common.components.discardChanges;

test("Edit Dashboard held back by a leave prompt, then Keep Editing, does not open Edit mode on a later visit", async () => {
  await openAddress("/contacts/new");
  await pageTitle(copy.records.page.new(copy.terms.contact));
  const name = screen.getByRole("textbox", { name: copy.records.fields.name });
  fireEvent.change(name, { target: { value: "Ira" } });
  act(() => name.blur());

  await runRow(copy.dashboard.edit.editDashboard);
  const prompt = await screen.findByRole("alertdialog", { name: discard.title });
  fireEvent.click(within(prompt).getByRole("button", { name: discard.cancelButton }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());

  press("d", {}, document.body);
  fireEvent.click(within(await screen.findByRole("alertdialog", { name: discard.title })).getByRole("button", { name: discard.confirmButton }));
  await pageTitle(copy.app.nav.dashboard);
  expect(await screen.findByRole("button", { name: copy.dashboard.edit.editDashboard })).toBeDefined();
  expect(screen.queryByRole("button", { name: copy.dashboard.edit.done })).toBeNull();
});

test("Open Notifications on a page with no bell does nothing, then or later", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const answer = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (url === `/api/entities/contacts/${lena.id}` ? Response.json({ id: lena.id }) : answer(url, init)));
  await openAddress(`/contacts/${lena.id}`);
  await pageTitle(copy.app.routeError.pageTitle);

  await runRow(words.openNotifications);
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await settle();
  press("c", {}, document.body);

  await pageTitle(contactsTitle);
  await settle();
  expect(screen.queryByRole("dialog", { name: copy.app.notifications.title })).toBeNull();
});

test("Switch Theme switches between light and dark", async () => {
  await openContacts();
  const shown = () => (document.documentElement.classList.contains("dark") ? "dark" : "light");
  await waitFor(() => expect(shown()).toBe("dark"));

  await runRow(words.switchTheme);

  await waitFor(() => expect(shown()).toBe("light"));
  expect(settings.theme).toBe("light");
});

test("Undo from the menu undoes the last change", async () => {
  await openContacts();

  await runRow(copy.common.undo);

  await waitFor(() => expect(sent).toContain("/api/changes/undo-latest"));
});

const records = copy.app.commands.groups.records;
const rowNames = (rows: HTMLElement[]) => rows.map((row) => row.querySelector("[title]")?.getAttribute("title"));

async function typeInMenu(term: string) {
  pressMenuKey();
  const dialog = await menu();
  const search = within(dialog).getByRole("combobox", { name: words.title });
  fireEvent.change(search, { target: { value: term } });
  return { dialog, search };
}

test("typing finds Organizations, Contacts, Applications and Notes, and Enter opens the first", async () => {
  await openContacts();

  const { dialog, search } = await typeInMenu("ac");

  await waitFor(() => expect(rowNames(groupRows(dialog, records))).toEqual(["Acme", "Acme", "Mara Acosta", "Tracking pace"]));
  expect(within(dialog).getAllByRole("group")[0]).toBe(within(dialog).getByRole("group", { name: records }));
  press("Enter", {}, search);
  await pageTitle("Acme");
  expect(path()).toBe(`/organizations/${acme.id}`);
  await waitFor(() => expect(screen.queryByRole("dialog", { name: words.title })).toBeNull());
});

test("a name that starts with the term comes before one with a word that does", async () => {
  await openContacts();

  const { dialog } = await typeInMenu("tr");

  await waitFor(() => expect(rowNames(groupRows(dialog, records))).toEqual(["Tracking pace", "Ana Trout"]));
});

test("an Interaction is never found", async () => {
  await openContacts();

  const { dialog } = await typeInMenu("ac");

  await waitFor(() => expect(groupRows(dialog, records)).toHaveLength(4));
  const asked = sent.filter((url) => url.startsWith("/api/search?")).map((url) => new URLSearchParams(url.slice("/api/search?".length)).get("types"));
  expect(asked).toEqual(["organizations,contacts,applications,notes,tasks,blocks"]);
});

test("a Block is found by name, reads its day and time, and picking it opens the Calendar on its day with the Block chosen", async () => {
  await openContacts();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const day = zonedWall(morning.start, zone).day;
  const when = copy.calendar.dayAt(formatDay(day, { weekday: "short", month: "short", day: "numeric" }), formatClockRange(morning.start, morning.end, zone));

  const { dialog, search } = await typeInMenu("deep");

  await waitFor(() => expect(rowNames(groupRows(dialog, records))).toEqual(["Deep focus"]));
  expect(groupRows(dialog, records)[0]?.textContent).toContain(`${blockType.labels.title.one}${copy.common.separator}${when}`);
  press("Enter", {}, search);
  await waitFor(() => expect(`${path()}${window.location.search}`).toBe(`/calendar?day=${day}&block=${deepFocus.id}`));
});

test("a Routine Block's hit reads as one, with its weekdays and its time, not a day", async () => {
  await openContacts();
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const days = copy.records.notes.rule.dayList(["Mon", "Sat"]);

  const { dialog } = await typeInMenu("reading");

  await waitFor(() => expect(rowNames(groupRows(dialog, records))).toEqual(["Reading hour"]));
  expect(groupRows(dialog, records)[0]?.textContent).toContain([copy.terms.routineBlock.title.one, days, formatClockRange(morning.start, morning.end, zone)].join(copy.common.separator));
});

test("New Contact “hal” opens a New Contact page with hal as its name", async () => {
  await openContacts();

  const { dialog } = await typeInMenu("hal");
  fireEvent.click(await within(dialog).findByRole("option", { name: copy.common.newNamed(copy.terms.contact.title.one, "hal") }));

  await pageTitle(copy.records.page.new(copy.terms.contact));
  expect(path()).toBe("/contacts/new");
  await waitFor(() => expect(screen.getByRole("textbox", { name: copy.records.fields.name })).toHaveProperty("value", "hal"));
  expect(writes).toEqual([]);
});

test("New Application shows without the typed text", async () => {
  await openContacts();

  const { dialog } = await typeInMenu("a");

  await waitFor(() =>
    expect(groupRows(dialog, words.groups.new).map((row) => labelOf(row))).toEqual([
      copy.records.page.new(copy.terms.application),
      copy.records.page.new(copy.terms.organization),
      copy.records.page.new(copy.terms.contact),
      copy.records.page.new(copy.terms.interaction),
      copy.records.page.new(copy.terms.task),
      copy.common.newNamed(copy.terms.organization.title.one, "a"),
      copy.common.newNamed(copy.terms.contact.title.one, "a"),
      copy.common.newNamed(copy.terms.note.title.one, "a"),
      copy.common.newNamed(copy.terms.task.title.one, "a"),
    ]),
  );
  expect(within(dialog).getAllByRole("group").at(-1)).toBe(within(dialog).getByRole("group", { name: words.groups.new }));
});

const settled = (dialog: HTMLElement, typed: string) =>
  waitFor(() => expect(groupRows(dialog, words.groups.new).map((row) => labelOf(row))).toContain(copy.common.newNamed(copy.terms.organization.title.one, typed)));

const highlighted = (dialog: HTMLElement) =>
  labelOf(
    within(dialog)
      .getAllByRole("option")
      .find((row) => row.getAttribute("aria-selected") === "true") as HTMLElement,
  );

test("typed text finds the plain New rows by name, above the rows with the typed name", async () => {
  await openContacts();

  const { dialog, search } = await typeInMenu("new: reminder");
  await waitFor(() => expect(groupRows(dialog, words.groups.new).map((row) => labelOf(row))[0]).toBe(copy.records.page.new(copy.terms.reminder)));
  expect(highlighted(dialog)).toBe(copy.records.page.new(copy.terms.reminder));

  fireEvent.change(search, { target: { value: "new: con" } });
  await waitFor(() => expect(highlighted(dialog)).toBe(copy.records.page.new(copy.terms.contact)));

  fireEvent.change(search, { target: { value: "new contact" } });
  await settled(dialog, "new contact");
  expect(groupRows(dialog, words.groups.new).map((row) => labelOf(row))).toEqual([
    copy.records.page.new(copy.terms.contact),
    copy.common.newNamed(copy.terms.organization.title.one, "new contact"),
    copy.common.newNamed(copy.terms.contact.title.one, "new contact"),
    copy.common.newNamed(copy.terms.note.title.one, "new contact"),
    copy.common.newNamed(copy.terms.task.title.one, "new contact"),
  ]);
  expect(highlighted(dialog)).toBe(copy.records.page.new(copy.terms.contact));
});

test("a search that finds no record but matches a command draws no Records group, so the row Enter runs is the first row shown", async () => {
  await openContacts();

  const { dialog } = await typeInMenu("undo");
  await settled(dialog, "undo");

  expect(within(dialog).queryByRole("group", { name: records })).toBeNull();
  expect(within(dialog).queryByText(copy.common.noMatches)).toBeNull();
  expect(labelOf(within(dialog).getAllByRole("option")[0] as HTMLElement)).toBe(highlighted(dialog));
});

test("a command that matches takes the highlight, so Enter never starts a draft while one does", async () => {
  await openContacts();

  const { dialog, search } = await typeInMenu("undo");
  await settled(dialog, "undo");
  expect(highlighted(dialog)).toBe(copy.common.undo);

  fireEvent.change(search, { target: { value: "go con" } });
  await waitFor(() => expect(highlighted(dialog)).toBe(copy.common.goTo(contactsTitle)));

  fireEvent.change(search, { target: { value: "set not" } });
  await waitFor(() => expect(highlighted(dialog)).toBe(copy.common.goTo(copy.common.sectionOf(copy.app.nav.settings, copy.app.settings.notifications.title))));

  fireEvent.change(search, { target: { value: "qqq" } });
  await settled(dialog, "qqq");
  expect(within(dialog).getAllByRole("group")).toEqual([within(dialog).getByRole("group", { name: words.groups.new })]);
  expect(highlighted(dialog)).toBe(copy.common.newNamed(copy.terms.organization.title.one, "qqq"));
});

test("opening the menu asks the server nothing until a letter is typed, and letters typed fast ask once", async () => {
  await openContacts();
  const searches = () => sent.filter((url) => url.startsWith("/api/search?")).map((url) => new URLSearchParams(url.slice("/api/search?".length)).get("q"));
  pressMenuKey();
  const dialog = await menu();
  await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(searches()).toEqual([]);

  const search = within(dialog).getByRole("combobox", { name: words.title });
  for (const term of ["m", "ma", "mar"]) fireEvent.change(search, { target: { value: term } });
  await waitFor(() => expect(rowNames(groupRows(dialog, records))).toEqual(["Mara Acosta"]));
  fireEvent.change(search, { target: { value: "" } });
  await act(() => new Promise((resolve) => setTimeout(resolve, 300)));

  expect(searches()).toEqual(["mar"]);
});

test("a failed search shows Retry, and Retry searches again", async () => {
  failSearch = true;
  await openContacts();

  const { dialog } = await typeInMenu("mar");

  expect(await within(dialog).findByRole("alert")).toBeDefined();
  failSearch = false;
  fireEvent.click(within(groupRows(dialog, records)[0] as HTMLElement).getByText(copy.common.retry));
  await waitFor(() => expect(rowNames(groupRows(dialog, records))).toEqual(["Mara Acosta"]));
  expect(within(dialog).queryByRole("alert")).toBeNull();
});

test("a term with many records lists twenty, then Show More lists the rest", async () => {
  await openContacts();

  const { dialog } = await typeInMenu("zed");

  await waitFor(() => expect(groupRows(dialog, records)).toHaveLength(21));
  const more = groupRows(dialog, records).at(-1) as HTMLElement;
  expect(more.textContent).toBe(copy.common.components.picker.showMore);
  fireEvent.click(more);
  await waitFor(() => expect(rowNames(groupRows(dialog, records))).toEqual(zeds.map((zed) => zed.values.name)));
});

test("records that arrive after typing take the highlight, even after arrows moved it", async () => {
  await openContacts();
  pressMenuKey();
  const dialog = await menu();
  const search = within(dialog).getByRole("combobox", { name: words.title });
  const selected = () =>
    within(dialog)
      .getAllByRole("option")
      .find((row) => row.getAttribute("aria-selected") === "true");
  press("ArrowDown", {}, search);
  press("ArrowDown", {}, search);
  expect(labelOf(selected() as HTMLElement)).toBe(copy.records.page.new(copy.terms.application));

  fireEvent.change(search, { target: { value: "app" } });

  expect(labelOf(selected() as HTMLElement)).toBe(copy.common.goTo(copy.terms.application.title.many));
  await waitFor(() => expect(rowNames(groupRows(dialog, records))).toEqual(["Applied Labs"]));
  expect(selected()).toBe(groupRows(dialog, records)[0]);
  press("ArrowDown", {}, search);
  await settle();
  expect(labelOf(selected() as HTMLElement)).toBe(copy.common.goTo(copy.terms.application.title.many));
});

test("once the text changes, records found for the old text are not highlighted and Enter opens none of them", async () => {
  await openContacts();
  const { dialog, search } = await typeInMenu("mara");
  await waitFor(() => expect(rowNames(groupRows(dialog, records))).toEqual(["Mara Acosta"]));

  fireEvent.change(search, { target: { value: "lena" } });
  press("Enter", {}, search);

  expect(
    within(dialog)
      .queryAllByRole("option")
      .filter((row) => row.getAttribute("aria-selected") === "true"),
  ).toEqual([]);
  expect(within(dialog).getByText(copy.common.components.relationPicker.searching)).toBeDefined();
  await settle();
  expect(path()).toBe("/contacts");
  await waitFor(() => expect(rowNames(groupRows(dialog, records))).toEqual(["Lena Hartmann"]));
  expect(highlighted(dialog)).toBe(groupRows(dialog, records)[0]?.textContent);
});

test("the search box names the highlighted row from the start, and after records arrive", async () => {
  await openContacts();
  pressMenuKey();
  const dialog = await menu();
  const search = within(dialog).getByRole("combobox", { name: words.title });
  const named = () => document.getElementById(search.getAttribute("aria-activedescendant") ?? "");

  await waitFor(() => expect(named()?.getAttribute("aria-selected")).toBe("true"));

  fireEvent.change(search, { target: { value: "mara" } });
  await waitFor(() => expect(rowNames(groupRows(dialog, records))).toEqual(["Mara Acosta"]));
  await waitFor(() => expect(named()).toBe(groupRows(dialog, records)[0]));
});

const settingsTitle = copy.app.nav.settings;
const inSettings = (section: string) => copy.common.goTo(copy.common.sectionOf(settingsTitle, section));
const searches = () => sent.filter((url) => url.startsWith("/api/search?"));

test("go: lists only Go to rows, Settings first and its sections below, and searches no records", async () => {
  await openContacts();

  const { dialog } = await typeInMenu("go: set");

  await waitFor(() =>
    expect(groupRows(dialog, words.groups.goTo).map((row) => labelOf(row))).toEqual([
      copy.common.goTo(settingsTitle),
      inSettings(copy.app.settings.profile.title),
      inSettings(copy.app.settings.general),
      inSettings(copy.app.settings.calendar.title),
      inSettings(copy.app.settings.notifications.title),
      inSettings(copy.app.settings.data.title),
      inSettings(copy.app.settings.help),
    ]),
  );
  expect(within(dialog).getAllByRole("group")).toEqual([within(dialog).getByRole("group", { name: words.groups.goTo })]);
  await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(searches()).toEqual([]);
});

test("a prefix takes any case, with or without a space after its colon, and the words after it narrow the rows", async () => {
  await openContacts();

  const { dialog, search } = await typeInMenu("GO:settings pro");
  await waitFor(() => expect(groupRows(dialog, words.groups.goTo).map((row) => labelOf(row))).toEqual([inSettings(copy.app.settings.profile.title)]));

  fireEvent.change(search, { target: { value: "Set: " } });
  await waitFor(() =>
    expect(groupRows(dialog, words.groups.actions).map((row) => labelOf(row))).toEqual([words.switchTheme, ...themeRows, copy.common.undo, copy.common.redo, copy.dashboard.edit.editDashboard]),
  );

  fireEvent.change(search, { target: { value: "new:hal" } });
  await waitFor(() => expect(groupRows(dialog, words.groups.new).map((row) => labelOf(row))).toContain(copy.common.newNamed(copy.terms.contact.title.one, "hal")));
  expect(within(dialog).getAllByRole("group")).toEqual([within(dialog).getByRole("group", { name: words.groups.new })]);
  await act(() => new Promise((resolve) => setTimeout(resolve, 300)));
  expect(searches()).toEqual([]);
});

test("a word that is not a prefix, or a prefix without its colon, searches as usual", async () => {
  await openContacts();

  const { dialog, search } = await typeInMenu("go set");
  await waitFor(() => expect(groupRows(dialog, words.groups.goTo).map((row) => labelOf(row))).toContain(copy.common.goTo(settingsTitle)));
  await settled(dialog, "go set");

  fireEvent.change(search, { target: { value: "mara: x" } });
  await settled(dialog, "mara: x");

  const asked = searches().map((url) => new URLSearchParams(url.slice("/api/search?".length)).get("q"));
  expect(asked).toEqual(["go set", "mara: x"]);
});

test("several words find a row when each starts a word of its name", async () => {
  await openContacts();

  const { dialog, search } = await typeInMenu("go con");
  await waitFor(() => expect(groupRows(dialog, words.groups.goTo).map((row) => labelOf(row))[0]).toBe(copy.common.goTo(contactsTitle)));

  fireEvent.change(search, { target: { value: "set not" } });
  await waitFor(() => expect(groupRows(dialog, words.groups.goTo).map((row) => labelOf(row))).toEqual([inSettings(copy.app.settings.notifications.title)]));
});

test("go: general finds Settings, General", async () => {
  await openContacts();

  const { dialog } = await typeInMenu("go: general");

  await waitFor(() => expect(groupRows(dialog, words.groups.goTo).map((row) => labelOf(row))).toEqual([inSettings(copy.app.settings.general)]));
});

test("keyboard or shortcuts finds the row that opens Keyboard Shortcuts in Help, with the ? key on it", async () => {
  await openContacts();
  const keyboardShortcuts = copy.common.goTo(copy.app.settings.keyboardShortcuts);

  const { dialog, search } = await typeInMenu("shortcuts");
  await waitFor(() => expect(groupRows(dialog, words.groups.goTo).map((row) => labelOf(row))).toEqual([keyboardShortcuts]));
  fireEvent.change(search, { target: { value: "keyboard" } });
  await settled(dialog, "keyboard");
  const row = groupRows(dialog, words.groups.goTo)[0] as HTMLElement;
  expect(labelOf(row)).toBe(keyboardShortcuts);
  expect(keyOf(row)).toBe("?");

  press("Enter", {}, search);
  expect(await screen.findByRole("heading", { level: 2, name: copy.app.settings.help })).toBeDefined();
  expect(path()).toBe("/settings/help");
  expect(window.location.hash).toBe("#keyboard-shortcuts");
  expect(document.getElementById("keyboard-shortcuts")?.textContent).toContain(copy.app.settings.keyboardShortcuts);
});

test("set: dark finds the row that sets the theme to Dark, and each theme value has one", async () => {
  await openContacts();
  const theme = copy.app.settings.theme;

  const { dialog, search } = await typeInMenu("set: dark");
  await waitFor(() => expect(groupRows(dialog, words.groups.actions).map((row) => labelOf(row))).toEqual([words.setTheme(theme.dark)]));

  fireEvent.change(search, { target: { value: "set: theme" } });
  await waitFor(() =>
    expect(groupRows(dialog, words.groups.actions).map((row) => labelOf(row))).toEqual([words.switchTheme, words.setTheme(theme.dark), words.setTheme(theme.light), words.setTheme(theme.system)]),
  );
  fireEvent.click(groupRows(dialog, words.groups.actions)[3] as HTMLElement);
  await waitFor(() => expect(settings.theme).toBe("system"));
});

test("each example Help shows for a prefix highlights the row Help says it finds", async () => {
  await openContacts();
  const { dialog, search } = await typeInMenu("");
  for (const { example } of searchPrefixes) {
    if (!example) continue;
    fireEvent.change(search, { target: { value: example.typed } });
    await waitFor(() => expect(highlighted(dialog)).toBe(example.finds));
  }
});

test("Open Notifications is a Go to row", async () => {
  await openContacts();
  pressMenuKey();
  const dialog = await menu();

  expect(groupRows(dialog, words.groups.goTo).map((row) => labelOf(row))).toContain(words.openNotifications);
  expect(groupRows(dialog, words.groups.actions).map((row) => labelOf(row))).not.toContain(words.openNotifications);
});

test("the hint line names the command prefixes on desktop, and every prefix on a phone", async () => {
  await openContacts();
  pressMenuKey();
  let dialog = await menu();
  const prefixes = () => [...dialog.querySelectorAll("kbd")].map((cap) => cap.textContent).filter((text) => text?.endsWith(":"));
  expect(prefixes()).toEqual([words.prefixes.new, words.prefixes.goTo, words.prefixes.actions]);

  cleanup();
  vi.stubGlobal("innerWidth", 400);
  await openContacts();
  pressMenuKey();
  dialog = await menu();
  expect(prefixes()).toEqual(searchPrefixes.map(({ prefix }) => prefix));
  expect(prefixes()).toEqual(expect.arrayContaining([words.prefixes.lists, words.prefixes.views, words.typePrefixes.notes, words.typePrefixes.organizations]));
});

test("on a phone a prefix chip puts its prefix in front of the text, swaps another, and comes off on a second tap, keeping focus in the box", async () => {
  vi.stubGlobal("innerWidth", 400);
  await openContacts();
  const { dialog, search } = await typeInMenu("hal");
  const box = search as HTMLTextAreaElement;
  const chip = (prefix: string) => within(dialog).getByRole("button", { name: searchPrefixes.find((each) => each.prefix === prefix)?.label });
  const tap = (prefix: string) => {
    expect(fireEvent.mouseDown(chip(prefix))).toBe(false);
    fireEvent.click(chip(prefix));
  };
  const pressed = () =>
    within(dialog)
      .queryAllByRole("button", { pressed: true })
      .map((button) => button.textContent);
  const org = words.typePrefixes.organizations ?? "";
  act(() => box.focus());

  tap(words.prefixes.goTo);
  expect(box.value).toBe(`${words.prefixes.goTo} hal`);
  expect(pressed()).toEqual([words.prefixes.goTo]);
  expect(document.activeElement).toBe(box);
  expect(box.selectionStart).toBe(box.value.length);

  tap(org);
  expect(box.value).toBe(`${org} hal`);
  expect(pressed()).toEqual([org]);

  tap(org);
  expect(box.value).toBe("hal");
  expect(pressed()).toEqual([]);
  expect(document.activeElement).toBe(box);
});

test("Ctrl+J moves the highlight down and Ctrl+K moves it up, and the menu stays open", async () => {
  await openContacts();
  const { dialog, search } = await typeInMenu("set: theme");
  await waitFor(() => expect(highlighted(dialog)).toBe(words.switchTheme));

  press("j", { ctrlKey: true }, search);
  press("j", { ctrlKey: true }, search);
  expect(highlighted(dialog)).toBe(words.setTheme(copy.app.settings.theme.light));
  press("k", { ctrlKey: true }, search);
  await settle();
  expect(highlighted(dialog)).toBe(words.setTheme(copy.app.settings.theme.dark));
  expect(screen.getByRole("dialog", { name: words.title })).toBeDefined();
});

test("an option list is found by name and opens its edit page", async () => {
  await openContacts();
  const { dialog, search } = await typeInMenu("list: stag");
  await waitFor(() => expect(groupRows(dialog, words.groups.lists).map((row) => labelOf(row))).toEqual([copy.terms.stage.title.many]));
  expect(within(dialog).queryByRole("group", { name: words.groups.goTo })).toBeNull();

  press("Enter", {}, search);
  await waitFor(() => expect(path()).toBe("/fields/stages"));
});

test("a saved view is found by its name, or with view: by its name and its type, and opens its list on that view", async () => {
  const hiring = testView(1, { name: "Hiring Managers" });
  views = [hiring];
  await openAddress("/organizations");
  await pageTitle(copy.terms.organization.title.many);
  const { dialog, search } = await typeInMenu("hiring");
  await waitFor(() => expect(rowNames(groupRows(dialog, words.groups.views))).toEqual(["Hiring Managers"]));

  fireEvent.change(search, { target: { value: "contacts hiring" } });
  await settle();
  expect(within(dialog).queryByRole("group", { name: words.groups.views })).toBeNull();

  fireEvent.change(search, { target: { value: "view: contacts hiring" } });
  await waitFor(() => expect(rowNames(groupRows(dialog, words.groups.views))).toEqual(["Hiring Managers"]));
  fireEvent.click(groupRows(dialog, words.groups.views)[0] as HTMLElement);
  await waitFor(() => expect(`${path()}${window.location.search}`).toBe(`/contacts?view=${hiring.id}`));
});

test("typing a type's name offers Only that type, which narrows the search to it", async () => {
  await openContacts();
  const { dialog, search } = await typeInMenu("notes");
  const only = words.only(copy.terms.note.title.many);
  await waitFor(() => expect(groupRows(dialog, words.groups.only).map((row) => labelOf(row))).toEqual([only]));

  fireEvent.click(groupRows(dialog, words.groups.only)[0] as HTMLElement);
  await waitFor(() => expect(search).toHaveProperty("value", `${words.typePrefixes.notes} `));
  await waitFor(() => expect(rowNames(groupRows(dialog, records))).toEqual(["Applied Labs", "Tracking pace"]));
  expect(within(dialog).queryByRole("group", { name: words.groups.goTo })).toBeNull();
  expect(screen.getByRole("dialog", { name: words.title })).toBeDefined();
});

test("records whose name matches come first, then pages and commands, then records that match only in their text", async () => {
  textHits = { dash: [{ type: "notes", record: testRecord(12, { ...emptyEntityValues(noteType), title: "Weekly review" }), named: false }] };
  await openContacts();
  const { dialog } = await typeInMenu("dash");
  await waitFor(() => expect(rowNames(groupRows(dialog, words.groups.inText))).toEqual(["Weekly review"]));

  const groups = within(dialog).getAllByRole("group");
  const inText = within(dialog).getByRole("group", { name: words.groups.inText });
  expect(groups.indexOf(within(dialog).getByRole("group", { name: words.groups.goTo }))).toBeLessThan(groups.indexOf(inText));
  expect(groups.at(-1)).toBe(inText);
  expect(highlighted(dialog)).toBe(copy.common.goTo(copy.app.nav.dashboard));
});
