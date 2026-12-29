import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  contactType,
  copy,
  emptyProfile,
  goalSettings,
  interactionType,
  noteType,
  notificationKinds,
  organizationType,
  optionListColorSettings,
  settingDefinitions,
  settingsPairErrors,
  type Settings,
} from "@nextrole/shared";
import { App } from "../App";
import { dashboardPath } from "../dashboard/api";
import { defaultRead } from "../dashboard/fake-api";
import { profilePath } from "../profile/api";
import { sectionAnchor } from "../components/section-anchor";
import { settingsLayout, settingsSections } from "./layout";

interface Change {
  id: string;
  label: string;
  before: string;
}

function fakeApi() {
  const state: Record<string, unknown> = Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default]));
  const journal: Change[] = [];
  const undone: (Change & { after: string })[] = [];
  const requests: string[] = [];
  const patches: unknown[] = [];

  function undo(change: Change | undefined) {
    if (!change) return Response.json({ nothing: copy.changes.undo.nothingToUndoError });
    journal.splice(journal.indexOf(change), 1);
    undone.push({ ...change, after: String(state.accentColor) });
    state.accentColor = change.before;
    return Response.json({ undone: { id: change.id, label: change.label } });
  }

  function redo() {
    const change = undone.pop();
    if (!change) return Response.json({ nothing: copy.changes.undo.nothingToRedoError });
    journal.push(change);
    state.accentColor = change.after;
    return Response.json({ redone: { id: change.id, label: change.label } });
  }

  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    requests.push(`${method} ${url}`);
    if (method === "GET" && url === "/api/settings") return Response.json(state);
    if (method === "GET" && url === dashboardPath) return Response.json(defaultRead);
    if (method === "GET" && url === profilePath) return Response.json(emptyProfile);
    if (method === "PATCH" && url === "/api/settings") {
      const body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      const errors = settingsPairErrors({ ...state, ...body } as Settings, Object.keys(body));
      const [message] = Object.values(errors);
      if (message) return Response.json({ message, errors }, { status: 400 });
      const change = { id: `c${journal.length + 1}`, label: "Changed Accent color", before: String(state.accentColor) };
      patches.push(JSON.parse(String(init?.body)));
      Object.assign(state, JSON.parse(String(init?.body)));
      journal.push(change);
      undone.length = 0;
      return Response.json({ data: state, change: { id: change.id, label: change.label } });
    }
    if (method === "POST" && url === "/api/changes/undo-latest") return undo(journal.at(-1));
    if (method === "POST" && url === "/api/changes/redo-latest") return redo();
    const undoMatch = url.match(/^\/api\/changes\/(.+)\/undo$/);
    if (method === "POST" && undoMatch) return undo(journal.find((change) => change.id === undoMatch[1]));
    return Response.json({ message: "not found" }, { status: 404 });
  });

  return { fetch, requests, patches };
}

let api: ReturnType<typeof fakeApi>;

beforeEach(() => {
  api = fakeApi();
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(Element.prototype, "animate");
  document.documentElement.removeAttribute("style");
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});

async function openSettings() {
  window.history.replaceState(null, "", `/settings/${settingsSections.general.id}`);
  render(<App />);
  await screen.findByRole("combobox", { name: copy.app.settings.accentColor.label });
}

async function save(color: string) {
  fireEvent.click(await screen.findByRole("combobox", { name: copy.app.settings.accentColor.label }));
  fireEvent.click(await screen.findByRole("option", { name: color }));
  await waitFor(() => expect(api.requests).toContain("PATCH /api/settings"));
}

const accent = () => screen.getByRole("combobox", { name: copy.app.settings.accentColor.label }).textContent;

test("the Accent Color menu says which color is chosen to a screen reader", async () => {
  await openSettings();

  fireEvent.click(screen.getByRole("combobox", { name: copy.app.settings.accentColor.label }));

  const list = await screen.findByRole("listbox");
  expect(within(list).getByRole("option", { name: copy.app.settings.accentColor.white }).getAttribute("aria-checked")).toBe("true");
  expect(within(list).getByRole("option", { name: copy.app.settings.accentColor.blue }).getAttribute("aria-checked")).toBe("false");
});

test("Settings say they are loading to a screen reader", async () => {
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url === "/api/settings" ? new Promise(() => {}) : api.fetch(url, init)));
  window.history.replaceState(null, "", `/settings/${settingsSections.general.id}`);
  render(<App />);

  expect(await within(await screen.findByRole("main")).findByRole("status", { name: copy.common.loadingLabel })).toBeDefined();
});

test("Settings opens from the sidebar on General, one section per view", async () => {
  render(<App />);

  fireEvent.click(await screen.findByRole("link", { name: copy.app.nav.settings }));

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.settings })).toBeDefined();
  expect(await screen.findByRole("heading", { level: 2, name: settingsSections.general.title })).toBeDefined();
  expect(window.location.pathname).toBe(`/settings/${settingsSections.general.id}`);
  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
});

test("each section holds its settings in groups, a titled group a region named by its title, and every setting but a list's Color switch and the Goals appears in exactly one section", async () => {
  await openSettings();
  const shown: string[] = [];

  for (const section of settingsLayout) {
    fireEvent.click(within(await screen.findByRole("navigation", { name: copy.app.settings.sectionsLabel })).getByRole("link", { name: section.title }));
    const region = await screen.findByRole("region", { name: section.title });
    for (const group of section.groups ?? []) {
      const holder = group.title ? await within(region).findByRole("region", { name: group.title }) : region;
      for (const key of Object.values(group.beside ?? {})) {
        expect(within(holder).getAllByRole("button", { name: new RegExp(`^${settingDefinitions[key].label}`) })).toHaveLength(1);
        shown.push(key);
      }
      for (const key of group.keys) {
        expect(await within(holder).findAllByLabelText(settingDefinitions[key].label)).toHaveLength(1);
        expect(screen.getAllByLabelText(settingDefinitions[key].label)).toHaveLength(1);
        shown.push(key);
      }
    }
  }

  expect(shown.sort()).toEqual(
    Object.keys(settingDefinitions)
      .filter((key) => !Object.hasOwn(optionListColorSettings, key) && !Object.hasOwn(goalSettings, key))
      .sort(),
  );
});

test("a saved setting shows itself, with no toast; Ctrl+Z undoes it and Ctrl+Shift+Z redoes it", async () => {
  await openSettings();
  expect(accent()).toBe(copy.app.settings.accentColor.white);

  await save(copy.app.settings.accentColor.blue);
  expect(accent()).toBe(copy.app.settings.accentColor.blue);
  await waitFor(() => expect(api.requests.lastIndexOf("GET /api/settings")).toBeGreaterThan(api.requests.indexOf("PATCH /api/settings")));
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();

  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  expect(await screen.findByText(copy.changes.undo.undone)).toBeDefined();
  await waitFor(() => expect(accent()).toBe(copy.app.settings.accentColor.white));
  expect(api.requests).toContain("POST /api/changes/undo-latest");

  fireEvent.keyDown(document.body, { key: "Z", ctrlKey: true, shiftKey: true });
  expect(await screen.findByText(copy.changes.undo.redone)).toBeDefined();
  await waitFor(() => expect(accent()).toBe(copy.app.settings.accentColor.blue));
  expect(api.requests).toContain("POST /api/changes/redo-latest");
});

test("Ctrl+Z and Ctrl+Shift+Z with nothing to undo or redo say so", async () => {
  await openSettings();

  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  expect(await screen.findByText(copy.changes.undo.nothingToUndoError)).toBeDefined();

  fireEvent.keyDown(document.body, { key: "Z", ctrlKey: true, shiftKey: true });
  expect(await screen.findByText(copy.changes.undo.nothingToRedoError)).toBeDefined();
});

test("on a phone the bare address opens General, and the section tabs", async () => {
  vi.stubGlobal("innerWidth", 400);
  window.history.replaceState(null, "", "/settings");
  render(<App />);

  expect(await screen.findByRole("region", { name: settingsSections.general.title })).toBeDefined();
  expect(window.location.pathname).toBe(`/settings/${settingsSections.general.id}`);
  expect(screen.getByRole("heading", { level: 1, name: copy.app.nav.settings })).toBeDefined();
  expect(screen.getByRole("navigation", { name: copy.app.settings.sectionsLabel })).toBeDefined();
});

test.each([
  ["a desktop", 1280],
  ["a phone", 400],
])("on %s, switching sections adds no history, so Back leaves Settings for the page before it", async (_, width) => {
  vi.stubGlobal("innerWidth", width);
  window.history.replaceState(null, "", "/");
  render(<App />);
  if (width < 768) fireEvent.click(await screen.findByRole("button", { name: copy.app.nav.more }));
  fireEvent.click(await screen.findByRole("link", { name: copy.app.nav.settings }));
  const sectionLink = async (title: string) => within(await screen.findByRole("navigation", { name: copy.app.settings.sectionsLabel, hidden: true })).getByRole("link", { name: title, hidden: true });
  await waitFor(async () => expect((await sectionLink(settingsSections.general.title)).getAttribute("aria-current")).toBe("page"));

  const switches = settingsLayout.map((section) => section.title).toReversed();
  for (const title of [...switches, ...switches]) {
    fireEvent.click(await sectionLink(title));
    await waitFor(async () => expect((await sectionLink(title)).getAttribute("aria-current")).toBe("page"));
  }

  window.history.back();
  await waitFor(() => expect(window.location.pathname).toBe("/"));
});

const touch = { pointerId: 1, pointerType: "touch", isPrimary: true, button: 0, clientY: 300 };

async function swipeSection(from: number, to: number) {
  const panel = (await screen.findByRole("heading", { level: 2 })).closest("[data-config-scroller]") as HTMLElement;
  fireEvent.pointerDown(panel, { ...touch, clientX: from });
  fireEvent.pointerMove(window, { ...touch, clientX: (from + to) / 2 });
  fireEvent.pointerUp(window, { ...touch, clientX: to });
}

test("on a phone a swipe on the section opens the next or previous one, and the first has no previous", async () => {
  vi.stubGlobal("innerWidth", 400);
  window.history.replaceState(null, "", `/settings/${settingsLayout[0].id}`);
  render(<App />);
  await screen.findByRole("region", { name: settingsLayout[0].title });

  await swipeSection(150, 300);
  expect(window.location.pathname).toBe(`/settings/${settingsLayout[0].id}`);

  await swipeSection(300, 150);
  await waitFor(() => expect(window.location.pathname).toBe(`/settings/${settingsLayout[1].id}`));
  await swipeSection(300, 150);
  await waitFor(() => expect(window.location.pathname).toBe(`/settings/${settingsLayout[2].id}`));
  await swipeSection(150, 300);
  await waitFor(() => expect(window.location.pathname).toBe(`/settings/${settingsLayout[1].id}`));
});

test("on a desktop a touch swipe does not change the section", async () => {
  vi.stubGlobal("innerWidth", 1280);
  await openSettings();
  await swipeSection(900, 500);
  expect(window.location.pathname).toBe(`/settings/${settingsSections.general.id}`);
});

test("Reduce Motion shows no description whatever is chosen", async () => {
  await openSettings();

  const group = await screen.findByRole("radiogroup", { name: copy.app.settings.reduceMotion.label });
  for (const label of [copy.app.settings.reduceMotion.on, copy.app.settings.reduceMotion.off, copy.app.settings.reduceMotion.system]) {
    fireEvent.click(within(group).getByRole("radio", { name: label }));
    expect(group.getAttribute("aria-describedby")).toBeNull();
  }
});

test("Appearance holds Accent Color, Theme and Reduce Motion in that order, Theme with no description", async () => {
  await openSettings();

  const region = screen.getByRole("region", { name: copy.app.settings.appearance });
  const titles = [...region.querySelectorAll("[data-setting-row] [data-slot=field-label]")].map((label) => label.textContent);
  expect(titles).toEqual([copy.app.settings.accentColor.label, copy.app.settings.theme.label, copy.app.settings.reduceMotion.label]);
  expect(within(region).getByRole("radiogroup", { name: copy.app.settings.theme.label }).getAttribute("aria-describedby")).toBeNull();
});

test.each([
  { width: 1440, icons: true },
  { width: 390, icons: false },
])("Theme offers Dark, Light and System, with icons at $width: $icons, the default chosen, and saves on choosing", async ({ width, icons }) => {
  vi.stubGlobal("innerWidth", width);
  await openSettings();

  const group = screen.getByRole("radiogroup", { name: copy.app.settings.theme.label });
  const words = copy.app.settings.theme;
  const choices = within(group).getAllByRole("radio");
  expect(choices.map((choice) => choice.textContent)).toEqual([words.dark, words.light, words.system]);
  for (const choice of choices) expect(choice.querySelector("svg") !== null).toBe(icons);
  expect(within(group).getByRole("radio", { name: words[settingDefinitions.theme.default] }).getAttribute("aria-checked")).toBe("true");

  fireEvent.click(within(group).getByRole("radio", { name: words.light }));
  await waitFor(() => expect(api.patches).toContainEqual({ theme: "light" }));
});

test("merging quick Stage changes saves in minutes, with its help once", async () => {
  await openSettings();

  const definition = settingDefinitions.stageGraceMinutes;
  const box = (await screen.findByRole("textbox", { name: definition.label })) as HTMLTextAreaElement;
  await waitFor(() => expect(box.value).toBe("5"));
  expect(screen.getAllByText(definition.description as string)).toHaveLength(1);
  expect(within(box.closest("[data-slot=field]") as HTMLElement).getByText(definition.unit?.many as string)).toBeDefined();
  box.focus();
  fireEvent.change(box, { target: { value: "0" } });
  fireEvent.keyDown(box, { key: "Enter" });

  await waitFor(() => expect(api.requests).toContain("PATCH /api/settings"));
});

test("Quiet After sits with the Pipeline settings and saves whole days, refusing a value out of bounds at the field", async () => {
  await openSettings();

  const definition = settingDefinitions.quietDays;
  const box = (await screen.findByRole("textbox", { name: definition.label })) as HTMLTextAreaElement;
  await waitFor(() => expect(box.value).toBe("7"));
  expect(within(screen.getByRole("region", { name: copy.app.settings.general })).getByRole("textbox", { name: definition.label })).toBe(box);
  expect(within(box.closest("[data-slot=field]") as HTMLElement).getByText(definition.unit?.many as string)).toBeDefined();
  box.focus();
  fireEvent.change(box, { target: { value: "0" } });
  fireEvent.keyDown(box, { key: "Enter" });
  expect(await screen.findByText(copy.app.settings.wholeNumber(definition.label, definition.min ?? 0, definition.max ?? 0))).toBeDefined();
  expect(api.requests).not.toContain("PATCH /api/settings");

  fireEvent.change(box, { target: { value: "10" } });
  fireEvent.keyDown(box, { key: "Enter" });
  await waitFor(() => expect(api.requests).toContain("PATCH /api/settings"));
});

async function openNotifications() {
  window.history.replaceState(null, "", "/settings/notifications");
  render(<App />);
  return screen.findByRole("region", { name: copy.app.settings.notifications.title });
}

test("Notifications comes after General and Calendar and holds This Device, Daily and Alerts, with a switch per Notification kind", async () => {
  const region = await openNotifications();
  expect(within(region).getByRole("heading", { name: copy.app.settings.notifications.thisDevice })).toBeDefined();
  expect(within(region).getByRole("heading", { name: copy.app.settings.notifications.alerts })).toBeDefined();
  expect(within(region).getByRole("heading", { name: copy.app.settings.notifications.daily })).toBeDefined();

  const sections = within(screen.getByRole("navigation", { name: copy.app.settings.sectionsLabel })).getAllByRole("link");
  expect(sections.map((link) => link.textContent)).toEqual([
    copy.app.settings.profile.title,
    copy.app.settings.general,
    copy.app.settings.calendar.title,
    copy.app.settings.notifications.title,
    copy.app.settings.data.title,
    copy.app.settings.help,
  ]);
  const switches = await within(region).findAllByRole("switch");
  expect(switches.map((control) => control.getAttribute("aria-checked"))).toEqual(notificationKinds.map(() => "true"));
  expect(within(region).getByText(copy.app.settings.notifications.push.insecureTag)).toBeDefined();
  expect(within(region).getByRole("switch", { name: copy.app.settings.notifications.reminderDue.label })).toBeDefined();
  expect(within(region).getByLabelText(copy.app.settings.notifications.digestTime.label)).toBeDefined();
  expect(within(region).getByRole("button", { name: new RegExp(`^${copy.app.settings.notifications.reminderLead.label}`) })).toBeDefined();
});

test("each Notification switch saves its own setting at once", async () => {
  const region = await openNotifications();

  for (const kind of notificationKinds) {
    fireEvent.click(await within(region).findByRole("switch", { name: kind.setting.label }));
    await waitFor(() => expect(api.patches).toContainEqual({ [kind.setting.key]: false }));
  }
});

test("Remind Me Before shows only while Planned Interactions is on", async () => {
  const region = await openNotifications();
  const { planned, reminderLead } = copy.app.settings.notifications;
  const lead = () => within(region).queryByRole("button", { name: new RegExp(`^${reminderLead.label}`) });
  const toggle = await within(region).findByRole("switch", { name: planned.label });
  expect(lead()).not.toBeNull();

  toggle.focus();
  fireEvent.click(toggle);
  await waitFor(() => expect(lead()).toBeNull());
  expect(document.activeElement).toBe(toggle);
  fireEvent.click(toggle);
  await waitFor(() => expect(lead()).not.toBeNull());
});

test("Digest Days starts on the first day of the week, saves a day turned off, and keeps the last one on", async () => {
  const region = await openNotifications();
  const days = within(await within(region).findByRole("group", { name: copy.app.settings.notifications.digestDays.label }));
  expect(days.getAllByRole("button").map((day) => day.getAttribute("aria-label"))).toEqual(["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]);

  let left = [0, 1, 2, 3, 4, 5, 6];
  for (const [name, day] of [
    ["Friday", 5],
    ["Saturday", 6],
    ["Sunday", 0],
    ["Tuesday", 2],
    ["Wednesday", 3],
    ["Thursday", 4],
  ] as const) {
    left = left.filter((each) => each !== day);
    fireEvent.click(days.getByRole("button", { name }));
    await waitFor(() => expect(api.patches.at(-1)).toEqual({ digestDays: left }));
  }
  fireEvent.click(days.getByRole("button", { name: "Monday" }));
  expect(days.getByRole("button", { name: "Monday" }).getAttribute("aria-pressed")).toBe("true");
  expect(api.patches).toHaveLength(6);
});

test("Digest Time saves when the box is left, and Remind Me Before takes any number of minutes, hours or days", async () => {
  const region = await openNotifications();

  const time = (await within(region).findByLabelText(copy.app.settings.notifications.digestTime.label)) as HTMLInputElement;
  await waitFor(() => expect(time.value).toBe("08:30"));
  time.focus();
  fireEvent.change(time, { target: { value: "07:15" } });
  expect(api.patches).toEqual([]);
  fireEvent.blur(time);
  await waitFor(() => expect(api.patches).toEqual([{ digestTime: "07:15" }]));

  const words = copy.common.lead;
  const lead = within(region).getByRole("button", { name: words.named(copy.app.settings.notifications.reminderLead.label, "1 hour before") });
  fireEvent.click(lead);
  const card = within(screen.getByRole("group", { name: copy.app.settings.notifications.reminderLead.label }));
  expect(card.queryByRole("radio", { name: words.off })).toBeNull();
  fireEvent.click(card.getByRole("combobox", { name: words.unit }));
  fireEvent.click(await screen.findByRole("option", { name: words.units.days }));
  fireEvent.change(card.getByRole("textbox", { name: words.count }), { target: { value: "3" } });
  expect(api.patches).toHaveLength(1);
  fireEvent.click(lead);
  await waitFor(() => expect(api.patches).toContainEqual({ reminderLead: 3 * 1440 }));
});

const calendar = copy.app.settings.calendar;

async function openCalendar() {
  window.history.replaceState(null, "", `/settings/${settingsSections.calendar.id}`);
  render(<App />);
  const region = await screen.findByRole("region", { name: calendar.title });
  await within(region).findByRole("radiogroup", { name: calendar.weekStart.label });
  return region;
}

test("Calendar holds Display (Default View, Snap To) and Schedule (Week Starts On, Day Starts, Day Ends), the choices as segmented controls set to Week, Monday and 15 minutes", async () => {
  const region = await openCalendar();

  const titles = [...region.querySelectorAll("[data-setting-row] [data-slot=field-label]")].map((label) => label.textContent);
  expect(titles).toEqual([calendar.calendarView.label, calendar.calendarSnap.label, calendar.weekStart.label, calendar.calendarFrom.label, calendar.calendarTo.label]);
  expect(within(region).getByRole("radio", { name: calendar.calendarView.week }).getAttribute("aria-checked")).toBe("true");
  expect(within(region).getByText(calendar.calendarView.description)).toBeTruthy();
  expect(within(region).getByRole("radio", { name: calendar.weekStart.monday }).getAttribute("aria-checked")).toBe("true");
  expect(within(region).getByRole("radio", { name: calendar.calendarSnap.minutes15 }).getAttribute("aria-checked")).toBe("true");
  expect((within(region).getByLabelText(calendar.calendarFrom.label) as HTMLInputElement).value).toBe("08:00");
  expect((within(region).getByLabelText(calendar.calendarTo.label) as HTMLInputElement).value).toBe("22:00");
});

test("each Calendar setting saves in place with no toast: the choices on choosing, the hours when the box is left", async () => {
  const region = await openCalendar();

  fireEvent.click(within(region).getByRole("radio", { name: calendar.calendarView.day }));
  await waitFor(() => expect(api.patches).toContainEqual({ calendarView: "day" }));
  fireEvent.click(within(region).getByRole("radio", { name: calendar.weekStart.sunday }));
  await waitFor(() => expect(api.patches).toContainEqual({ weekStart: "sunday" }));
  fireEvent.click(within(region).getByRole("radio", { name: calendar.calendarSnap.minutes30 }));
  await waitFor(() => expect(api.patches).toContainEqual({ calendarSnap: "30" }));

  const from = within(region).getByLabelText(calendar.calendarFrom.label) as HTMLInputElement;
  from.focus();
  fireEvent.change(from, { target: { value: "07:00" } });
  fireEvent.blur(from);
  await waitFor(() => expect(api.patches).toContainEqual({ calendarFrom: "07:00" }));

  await waitFor(() => expect(within(region).getByRole("radio", { name: calendar.calendarSnap.minutes30 }).getAttribute("aria-checked")).toBe("true"));
  expect(within(region).getByRole("radio", { name: calendar.weekStart.sunday }).getAttribute("aria-checked")).toBe("true");
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});

test("Day Ends at or before Day Starts shows the error at Day Ends, saves nothing, and clears once a later time saves", async () => {
  const region = await openCalendar();

  const to = within(region).getByLabelText(calendar.calendarTo.label) as HTMLInputElement;
  to.focus();
  fireEvent.change(to, { target: { value: "08:00" } });
  fireEvent.blur(to);

  const error = await within(region).findByText(calendar.endsAfterStarts);
  expect(to.getAttribute("aria-invalid")).toBe("true");
  expect(to.getAttribute("aria-describedby")).toContain(error.id);
  expect(within(region).getByLabelText(calendar.calendarFrom.label).getAttribute("aria-invalid")).toBeNull();
  expect(api.patches).toEqual([]);
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();

  to.focus();
  fireEvent.change(to, { target: { value: "20:00" } });
  fireEvent.blur(to);
  await waitFor(() => expect(api.patches).toEqual([{ calendarTo: "20:00" }]));
  await waitFor(() => expect(within(region).queryByText(calendar.endsAfterStarts)).toBeNull());
});

async function openHelp() {
  window.history.replaceState(null, "", `/settings/${settingsSections.help.id}`);
  render(<App />);
  return screen.findByRole("region", { name: copy.app.settings.help });
}

const rowIn = (group: HTMLElement, name: string) => within(group).getByRole("group", { name });
const keysOf = (row: HTMLElement) => [...row.querySelectorAll("kbd")].at(-1)?.textContent;
const shortcut = (group: HTMLElement, name: string) => keysOf(rowIn(group, name));
const shortcutsOf = (section: HTMLElement) => within(section).getByRole("region", { name: copy.app.settings.keyboardShortcuts });
const help = copy.app.settings.helpPage;
const words = copy.app.commands;

test("each prefix on Help shows its key, one example and what that example finds", async () => {
  const search = within(await openHelp()).getByRole("region", { name: copy.app.settings.search });
  const { prefixes, lists, examples } = words;
  const finds = [
    [lists.new, prefixes.new, examples.new, copy.records.page.new(contactType.labels)],
    [lists.goTo, prefixes.goTo, examples.goTo, copy.common.goTo(copy.common.sectionOf(copy.app.nav.settings, copy.app.settings.profile.title))],
    [lists.actions, prefixes.actions, examples.actions, words.setTheme(copy.app.settings.theme.dark)],
  ] as const;

  for (const [name, prefix, example, found] of finds) {
    const row = rowIn(search, name);
    expect(keysOf(row)).toBe(prefix);
    expect(row.textContent).toContain(`${example} ${help.finds(found)}`);
  }
  expect(keysOf(rowIn(search, lists.lists))).toBe(prefixes.lists);
  expect(keysOf(rowIn(search, lists.views))).toBe(prefixes.views);
  expect(keysOf(rowIn(search, words.only(noteType.labels.title.many)))).toBe(words.typePrefixes.notes);
  expect(keysOf(rowIn(search, words.only(organizationType.labels.title.many)))).toBe(words.typePrefixes.organizations);
});

test("Settings, Help lists each shortcut with its keys", async () => {
  const shortcuts = shortcutsOf(await openHelp());

  expect(shortcut(shortcuts, copy.common.goTo(contactType.labels.title.many))).toBe("C");
  expect(shortcut(shortcuts, copy.common.goTo(copy.app.nav.settings))).toBe(",");
  expect(shortcut(shortcuts, copy.common.goTo(copy.app.settings.keyboardShortcuts))).toBe("?");
  expect(shortcut(shortcuts, copy.records.page.new(interactionType.labels))).toBe("L");
  expect(shortcut(shortcuts, words.title)).toBe("Ctrl K");
  expect(shortcut(shortcuts, copy.common.redo)).toBe("Ctrl Shift Z");
  expect(shortcut(shortcuts, words.searchList)).toBe("/");
  expect(shortcut(shortcuts, words.sidebar)).toBe("Ctrl B");
  expect(shortcut(shortcuts, words.saveText)).toBe("Ctrl Enter");
  expect(shortcut(shortcuts, words.moveDown)).toBe("Ctrl J");
  expect(shortcut(shortcuts, words.moveUp)).toBe("Ctrl K");
  expect(within(shortcuts).queryByRole("group", { name: words.openNotifications })).toBeNull();
});

test("on a Mac the shortcut keys read ⌘", async () => {
  Object.defineProperty(navigator, "platform", { value: "MacIntel", configurable: true });
  try {
    const shortcuts = shortcutsOf(await openHelp());

    expect(shortcut(shortcuts, copy.app.commands.title)).toBe("⌘K");
    expect(shortcut(shortcuts, copy.common.redo)).toBe("⇧⌘Z");
    expect(shortcut(shortcuts, copy.app.commands.saveText)).toBe("⌘Enter");
    expect(shortcut(shortcuts, copy.app.commands.moveUp)).toBe("⌃K");
  } finally {
    Reflect.deleteProperty(navigator, "platform");
  }
});

test("Help is in the section tabs on a phone", async () => {
  vi.stubGlobal("innerWidth", 400);
  const section = await openHelp();

  const tabs = screen.getByRole("navigation", { name: copy.app.settings.sectionsLabel });
  expect(within(tabs).getByRole("link", { name: copy.app.settings.help }).getAttribute("aria-current")).toBe("page");
  expect(shortcut(shortcutsOf(section), copy.common.goTo(contactType.labels.title.many))).toBe("C");
});

function watchPager() {
  const slides: Keyframe[][] = [];
  Element.prototype.animate = function (this: Element, frames: Keyframe[] | PropertyIndexedKeyframes | null) {
    if (this.hasAttribute("data-pager")) slides.push(frames as Keyframe[]);
    let cancelled = false;
    return {
      pause: () => {},
      addEventListener: () => {},
      cancel: () => {
        cancelled = true;
      },
      set onfinish(done: (() => void) | null) {
        queueMicrotask(() => {
          if (!cancelled) act(() => done?.());
        });
      },
    } as unknown as Animation;
  };
  return slides;
}

const sectionTab = async (title: string) => within(await screen.findByRole("navigation", { name: copy.app.settings.sectionsLabel })).getByRole("link", { name: title });

async function leaveKept() {
  fireEvent.click(await screen.findByRole("button", { name: copy.common.components.discardChanges.cancelButton }));
  await waitFor(() => expect(screen.queryByRole("button", { name: copy.common.components.discardChanges.cancelButton })).toBeNull());
}

test("on a phone a tab change the unsaved changes guard holds back brings the section back, and a later swipe goes to the neighbor", async () => {
  vi.stubGlobal("innerWidth", 400);
  const region = await openCalendar();
  const slides = watchPager();
  const to = within(region).getByLabelText(calendar.calendarTo.label) as HTMLInputElement;
  to.focus();
  fireEvent.change(to, { target: { value: "07:00" } });

  await swipeSection(300, 150);
  await leaveKept();
  expect(window.location.pathname).toBe(`/settings/${settingsSections.calendar.id}`);
  expect(slides.at(-1)?.at(-1)).toEqual({ translate: "0px" });

  fireEvent.click(await sectionTab(settingsSections.data.title));
  await leaveKept();
  expect(slides.at(-1)?.at(-1)).toEqual({ translate: "0px" });

  fireEvent.change(to, { target: { value: "23:00" } });
  await swipeSection(300, 150);
  await waitFor(() => expect(window.location.pathname).toBe(`/settings/${settingsSections.notifications.id}`));
});

test("on a phone the tab strip moves to the next section as a swipe is let go, before the slide ends", async () => {
  vi.stubGlobal("innerWidth", 400);
  window.history.replaceState(null, "", `/settings/${settingsLayout[0].id}`);
  render(<App />);
  await screen.findByRole("region", { name: settingsLayout[0].title });
  const finishes: (() => void)[] = [];
  Element.prototype.animate = () =>
    ({
      pause: () => {},
      addEventListener: () => {},
      cancel: () => {},
      set onfinish(done: () => void) {
        finishes.push(done);
      },
    }) as unknown as Animation;

  await swipeSection(300, 150);
  expect((await sectionTab(settingsLayout[1].title)).hasAttribute("data-current")).toBe(true);
  expect((await sectionTab(settingsLayout[0].title)).hasAttribute("data-current")).toBe(false);
  expect(window.location.pathname).toBe(`/settings/${settingsLayout[0].id}`);
  act(() => finishes[0]?.());
  await waitFor(() => expect(window.location.pathname).toBe(`/settings/${settingsLayout[1].id}`));
});

test("on a phone the sections either side are drawn beside, hidden and inert, and an end section has one only", async () => {
  vi.stubGlobal("innerWidth", 400);
  window.history.replaceState(null, "", `/settings/${settingsLayout[0].id}`);
  render(<App />);
  await screen.findByRole("region", { name: settingsLayout[0].title });

  const [next] = await waitFor(() => {
    const panes = [...document.querySelectorAll("[data-beside]")];
    expect(panes).toHaveLength(1);
    return panes;
  });
  expect(next?.hasAttribute("inert")).toBe(true);
  expect(next?.getAttribute("aria-hidden")).toBe("true");
  expect(within(next as HTMLElement).getByRole("region", { name: settingsLayout[1].title, hidden: true })).toBeDefined();
  expect(screen.queryByRole("region", { name: settingsLayout[1].title })).toBeNull();
  const ids = [...document.querySelectorAll("[id]")].map((element) => element.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(api.requests.filter((request) => !request.startsWith("GET"))).toEqual([]);

  fireEvent.click(await sectionTab(settingsSections.help.title));
  await screen.findByRole("region", { name: settingsSections.help.title });
  await waitFor(() => expect([...document.querySelectorAll("[data-beside]")].map((pane) => pane.querySelector("section")?.id)).toEqual([sectionAnchor(settingsSections.data.id)]));
});
