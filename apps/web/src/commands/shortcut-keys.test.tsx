import { contactType, copy, emptyEntityValues, settingDefinitions } from "@nextrole/shared";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { backend, openAddress, openMoreMenu, resetPage, setupApplications } from "../entities/entity-pages-fixtures";
import { testRecord } from "../entities/fake-api";

const lena = testRecord(5, { ...emptyEntityValues(contactType), name: "Lena Hartmann" });

const contactsTitle = copy.terms.contact.title.many;
const newInteraction = copy.records.page.new(copy.terms.interaction);

let settings: Record<string, unknown>;

beforeEach(() => {
  setupApplications([backend], { records: { contacts: [structuredClone(lena)], interactions: [] } });
  settings = { ...Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])), theme: "dark" };
  const entities = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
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
const pageTitle = (name: string) => screen.findByRole("heading", { level: 1, name });
const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));
const path = () => window.location.pathname;

async function openLena() {
  await openAddress(`/contacts/${lena.id}`);
  await pageTitle("Lena Hartmann");
}

test("C opens Contacts and D the Dashboard", async () => {
  await openAddress("/organizations");
  await pageTitle(copy.terms.organization.title.many);

  press("c");
  await pageTitle(contactsTitle);
  press("d");
  await pageTitle(copy.app.nav.dashboard);
});

test("letters typed in a text box or the notes editor do not navigate", async () => {
  await openLena();

  for (const name of [copy.records.fields.name, copy.terms.notes.title]) {
    const box = screen.getByRole("textbox", { name });
    box.focus();
    press("c", {}, box);
    await settle();
    expect(path()).toBe(`/contacts/${lena.id}`);
  }
});

test("a letter with Ctrl, Cmd or Alt held does nothing", async () => {
  await openAddress("/organizations");
  await pageTitle(copy.terms.organization.title.many);

  for (const held of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) press("c", held);
  await settle();

  expect(path()).toBe("/organizations");
});

test("a key held down acts once", async () => {
  await openAddress("/organizations");
  await pageTitle(copy.terms.organization.title.many);

  press("c", { repeat: true });
  await settle();

  expect(path()).toBe("/organizations");
});

test("keys do nothing while a dialog or menu is open", async () => {
  await openLena();

  const menu = await openMoreMenu();
  press("o", {}, menu);
  await settle();
  expect(path()).toBe(`/contacts/${lena.id}`);

  press("Escape", {}, menu);
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
  fireEvent.click(screen.getByRole("button", { name: new RegExp(`^${copy.app.notifications.title}`) }));
  const dialog = await screen.findByRole("dialog");
  press("o", {}, dialog);
  await settle();
  expect(path()).toBe(`/contacts/${lena.id}`);
});

test("L on a Contact page opens New Interaction with that Contact filled in", async () => {
  await openLena();

  press("l");

  await pageTitle(newInteraction);
  const contacts = within(screen.getByRole("region", { name: copy.records.page.detailsTitle })).getByRole("group", { name: contactsTitle });
  expect(await within(contacts).findByRole("link", { name: "Lena Hartmann" })).toBeDefined();
});

test("L on an Application page opens New Interaction with that Application filled in", async () => {
  await openAddress(`/applications/${backend.id}`);
  await pageTitle("Acme");

  press("l");

  await pageTitle(newInteraction);
  expect(new URLSearchParams(window.location.search).get("applications")).toBe(backend.id);
});

test("L on a list opens a blank New Interaction", async () => {
  await openAddress("/contacts");
  await pageTitle(contactsTitle);

  press("l");

  await pageTitle(newInteraction);
  expect(window.location.search).toBe("");
});

test("T switches between light and dark", async () => {
  await openAddress("/contacts");
  await pageTitle(contactsTitle);
  const shown = () => (document.documentElement.classList.contains("dark") ? "dark" : "light");
  await waitFor(() => expect(shown()).toBe("dark"));

  press("t");
  await waitFor(() => expect(shown()).toBe("light"));
  press("t");
  await waitFor(() => expect(shown()).toBe("dark"));
  expect(settings.theme).toBe("dark");
});

test("? opens Settings, Help", async () => {
  await openAddress("/contacts");
  await pageTitle(contactsTitle);

  press("?", { shiftKey: true });

  expect(await screen.findByRole("heading", { level: 2, name: copy.app.settings.help })).toBeDefined();
  expect(path()).toBe("/settings/help");
});

test("Shift with a letter does nothing", async () => {
  await openAddress("/organizations");
  await pageTitle(copy.terms.organization.title.many);

  press("C", { code: "KeyC", shiftKey: true });
  press("T", { code: "KeyT", shiftKey: true });
  await settle();

  expect(path()).toBe("/organizations");
  expect(settings.theme).toBe("dark");
});

test("on a Hebrew layout a letter, Ctrl+K and Ctrl+Z act by the key's place", async () => {
  await openAddress("/organizations");
  await pageTitle(copy.terms.organization.title.many);
  const sent: string[] = [];
  const answer = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    sent.push(url);
    if (url === "/api/changes/undo-latest") return Response.json({ undone: { id: "change-1", label: "Renamed “Lena” to “Lena Hartmann”" } });
    return answer(url, init);
  });

  press("ב", { code: "KeyC" });
  await pageTitle(contactsTitle);

  press("ז", { code: "KeyZ", ctrlKey: true });
  await waitFor(() => expect(sent).toContain("/api/changes/undo-latest"));

  press("ל", { code: "KeyK", ctrlKey: true });
  expect(await screen.findByRole("dialog", { name: copy.app.commands.title })).toBeDefined();
});
