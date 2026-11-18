import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { settingDefinitions } from "@nextrole/shared";
import { App } from "../App";
import { settingsLayout } from "./layout";

interface Change {
  id: string;
  label: string;
  before: string;
}

function fakeApi() {
  const state = { accentColor: "white", stageGraceMinutes: 5 };
  const journal: Change[] = [];
  const undone: (Change & { after: string })[] = [];
  const requests: string[] = [];

  function undo(change: Change | undefined) {
    if (!change) return Response.json({ message: "Nothing to undo." }, { status: 404 });
    journal.splice(journal.indexOf(change), 1);
    undone.push({ ...change, after: state.accentColor });
    state.accentColor = change.before;
    return Response.json({ undone: { id: change.id, label: change.label } });
  }

  function redo() {
    const change = undone.pop();
    if (!change) return Response.json({ message: "Nothing to redo." }, { status: 404 });
    journal.push(change);
    state.accentColor = change.after;
    return Response.json({ redone: { id: change.id, label: change.label } });
  }

  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    requests.push(`${method} ${url}`);
    if (method === "GET" && url === "/api/settings") return Response.json(state);
    if (method === "PATCH" && url === "/api/settings") {
      const change = { id: `c${journal.length + 1}`, label: "Changed Accent color", before: state.accentColor };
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

  return { fetch, requests };
}

let api: ReturnType<typeof fakeApi>;

beforeEach(() => {
  api = fakeApi();
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

async function openSettings() {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Settings" }));
  await screen.findByRole("combobox", { name: "Accent color" });
}

async function save(color: string) {
  fireEvent.click(await screen.findByRole("combobox", { name: "Accent color" }));
  fireEvent.click(await screen.findByRole("option", { name: color }));
  await waitFor(() => expect(api.requests).toContain("PATCH /api/settings"));
}

const accent = () => screen.getByRole("combobox", { name: "Accent color" }).textContent;

test("Settings opens from the sidebar on its first section, one section per view", async () => {
  render(<App />);

  fireEvent.click(await screen.findByRole("link", { name: "Settings" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeDefined();
  expect(await screen.findByRole("heading", { level: 2, name: settingsLayout[0].title })).toBeDefined();
  expect(window.location.pathname).toBe(`/settings/${settingsLayout[0].id}`);
  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
});

test("General holds the settings in titled groups, each a region named by its title", async () => {
  await openSettings();

  const section = screen.getByRole("region", { name: "General" });
  const appearance = within(section).getByRole("region", { name: "Appearance" });
  const pipeline = within(section).getByRole("region", { name: "Pipeline" });
  expect(within(appearance).getByRole("combobox", { name: settingDefinitions.accentColor.label })).toBeDefined();
  expect(within(appearance).getByRole("radiogroup", { name: settingDefinitions.reduceMotion.label })).toBeDefined();
  expect(within(pipeline).getByRole("textbox", { name: settingDefinitions.stageGraceMinutes.label })).toBeDefined();
});

test("every setting appears in exactly one section", async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Settings" }));
  const shown: string[] = [];

  for (const section of settingsLayout) {
    fireEvent.click(within(await screen.findByRole("navigation", { name: "Settings sections" })).getByRole("link", { name: section.title }));
    await screen.findByRole("heading", { level: 2, name: section.title });
    for (const key of section.groups.flatMap((group) => group.keys)) {
      expect(await screen.findAllByLabelText(settingDefinitions[key].label)).toHaveLength(1);
      shown.push(key);
    }
  }

  const expected = Object.keys(settingDefinitions);
  expect(shown.sort()).toEqual(expected.sort());
});

test("a saved setting shows itself, with no toast", async () => {
  await openSettings();
  expect(accent()).toBe("White");

  await save("Blue");
  expect(accent()).toBe("Blue");

  await waitFor(() => expect(api.requests.lastIndexOf("GET /api/settings")).toBeGreaterThan(api.requests.indexOf("PATCH /api/settings")));
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});

test("Ctrl+Z undoes the latest change", async () => {
  await openSettings();
  await save("Blue");

  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });

  expect(await screen.findByText("Undone: Changed Accent color")).toBeDefined();
  await waitFor(() => expect(accent()).toBe("White"));
  expect(api.requests).toContain("POST /api/changes/undo-latest");
});

test("Ctrl+Shift+Z redoes the change Ctrl+Z undid", async () => {
  await openSettings();
  await save("Blue");
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await waitFor(() => expect(accent()).toBe("White"));

  fireEvent.keyDown(document.body, { key: "Z", ctrlKey: true, shiftKey: true });

  expect(await screen.findByText("Redone: Changed Accent color")).toBeDefined();
  await waitFor(() => expect(accent()).toBe("Blue"));
  expect(api.requests).toContain("POST /api/changes/redo-latest");
});

test("Ctrl+Shift+Z with nothing to redo says so", async () => {
  await openSettings();

  fireEvent.keyDown(document.body, { key: "Z", ctrlKey: true, shiftKey: true });

  expect(await screen.findByText("Nothing to redo.")).toBeDefined();
});

test("Ctrl+Z with nothing to undo says so", async () => {
  await openSettings();

  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });

  expect(await screen.findByText("Nothing to undo.")).toBeDefined();
});

test("on a phone the bare address opens the first section, and the section tabs", async () => {
  vi.stubGlobal("fetch", api.fetch);
  vi.stubGlobal("innerWidth", 400);
  window.history.replaceState(null, "", "/settings");
  render(<App />);

  expect(await screen.findByRole("region", { name: settingsLayout[0].title })).toBeDefined();
  expect(window.location.pathname).toBe(`/settings/${settingsLayout[0].id}`);
  expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeDefined();
  expect(screen.getByRole("navigation", { name: "Settings sections" })).toBeDefined();
  vi.unstubAllGlobals();
});

test("merging quick Stage changes saves in minutes, with its help once", async () => {
  window.history.replaceState(null, "", "/settings/general");
  render(<App />);

  const definition = settingDefinitions.stageGraceMinutes;
  const box = (await screen.findByRole("textbox", { name: definition.label })) as HTMLTextAreaElement;
  await waitFor(() => expect(box.value).toBe("5"));
  expect(screen.getAllByText(definition.description as string)).toHaveLength(1);
  expect(within(box.closest("[data-slot=field]") as HTMLElement).getByText(definition.unit?.other as string)).toBeDefined();
  box.focus();
  fireEvent.change(box, { target: { value: "0" } });
  fireEvent.keyDown(box, { key: "Enter" });

  await waitFor(() => expect(api.requests).toContain("PATCH /api/settings"));
});
