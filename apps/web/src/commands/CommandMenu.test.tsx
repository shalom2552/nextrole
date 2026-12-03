import { contactType, copy, dayOf, emptyEntityValues, settingDefinitions } from "@nextrole/shared";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { backend, openAddress, resetPage, setupApplications } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";

const lena = testRecord(5, { ...emptyEntityValues(contactType), name: "Lena Hartmann" });

const words = copy.app.commands;
const contactsTitle = copy.terms.contact.title.many;

let settings: Record<string, unknown>;
let sent: string[];

beforeEach(() => {
  setupApplications([backend], { records: { contacts: [structuredClone(lena)], interactions: [] } });
  settings = { ...Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])), theme: "dark" };
  sent = [];
  const entities = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    sent.push(url);
    if (url === "/api/changes/undo-latest") return Response.json({ undone: { id: "change-1", label: "Renamed “Lena” to “Lena Hartmann”" } });
    if (url !== "/api/settings") return entities(url, init);
    if (init?.method === "PATCH") Object.assign(settings, JSON.parse(String(init.body)));
    return Response.json(init?.method === "PATCH" ? { data: { ...settings }, change: { id: "c1", label: "Changed Theme" } } : settings);
  });
});
afterEach(() => {
  resetPage();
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

test("Ctrl+K opens Search or Create from a text box, Ctrl+K closes it, and focus goes back to the box", async () => {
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

test("the sidebar box opens it; on a phone the page bar button does, with the search box focused", async () => {
  await openContacts();
  const box = screen.getByRole("button", { name: words.title });
  expect(box.getAttribute("aria-keyshortcuts")).toBe("Control+K");
  fireEvent.click(box);
  await menu();

  cleanup();
  vi.stubGlobal("innerWidth", 400);
  await openContacts();
  const header = screen.getByRole("heading", { level: 1, name: contactsTitle }).closest("header") as HTMLElement;
  const buttons = within(header).getAllByRole("button");
  expect(buttons.map((button) => button.getAttribute("aria-label")).slice(-2)).toEqual([words.title, copy.app.notifications.named(0)]);
  fireEvent.click(within(header).getByRole("button", { name: words.title }));
  const sheet = await menu();
  await waitFor(() => expect(document.activeElement).toBe(within(sheet).getByRole("combobox", { name: words.title })));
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
  expect(groupRows(dialog, words.groups.actions).map((row) => labelOf(row))).toEqual([
    words.switchTheme,
    copy.common.undo,
    copy.common.redo,
    copy.dashboard.edit.editDashboard,
    words.openNotifications,
  ]);
  expect(within(dialog).getByText(words.hints.run)).toBeDefined();

  cleanup();
  vi.stubGlobal("innerWidth", 400);
  await openContacts();
  pressMenuKey();
  dialog = await menu();
  expect(dialog.querySelector("kbd")).toBeNull();
  expect(groupRows(dialog, words.groups.goTo).find((row) => row.textContent === copy.common.goTo(contactsTitle))?.getAttribute("aria-keyshortcuts")).toBe("C");
  expect(within(dialog).queryByText(words.hints.run)).toBeNull();
});

test("typing keeps the rows whose label has the term, a start first, then a word start, then the rest", async () => {
  await openContacts();
  pressMenuKey();
  const dialog = await menu();

  fireEvent.change(within(dialog).getByRole("combobox", { name: words.title }), { target: { value: "o" } });

  await waitFor(() => expect(groupRows(dialog, words.groups.actions).map((row) => labelOf(row))).toEqual([words.openNotifications, copy.common.undo, copy.common.redo, copy.dashboard.edit.editDashboard]));
  const newLabels = groupRows(dialog, words.groups.new).map((row) => labelOf(row));
  expect(newLabels[0]).toBe(copy.records.page.new(copy.terms.organization));
  expect(newLabels).not.toContain(copy.records.page.new(copy.terms.reminder));
  expect(groupRows(dialog, words.groups.goTo)[0]?.textContent).toBe(`${copy.common.goTo(copy.terms.organization.title.many)}O`);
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
  await waitFor(() => expect(within(dialog).getAllByRole("option")).toHaveLength(1));
  press("Enter", {}, search);
  await pageTitle(copy.terms.organization.title.many);
});

test("Go to Notifications opens Settings, Notifications", async () => {
  await openContacts();

  await runRow(copy.common.goTo(copy.app.settings.notifications.title));

  expect(await screen.findByRole("heading", { name: copy.app.settings.notifications.title })).toBeDefined();
  expect(path()).toBe("/settings/notifications");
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

test("Edit Dashboard opens the Dashboard in edit mode from any page", async () => {
  await openContacts();

  await runRow(copy.dashboard.edit.editDashboard);

  await pageTitle(copy.app.nav.dashboard);
  expect(await screen.findByRole("button", { name: copy.dashboard.edit.done })).toBeDefined();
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
