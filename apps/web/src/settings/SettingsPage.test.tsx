import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { settingDefinitions } from "@jobtracker/shared";
import { App } from "../App";
import { settingsLayout } from "./layout";

interface Change {
  id: string;
  label: string;
  before: string;
}

function fakeApi() {
  const state = { accentColor: "white" };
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
  await screen.findByRole("radiogroup", { name: "Accent color" });
}

async function save(color: string) {
  fireEvent.click(await screen.findByRole("radio", { name: color }));
  await screen.findByText("Changed Accent color");
}

const accent = () => screen.getAllByRole("radio").find((radio) => radio.getAttribute("aria-checked") === "true")?.getAttribute("aria-label");

test("Settings opens from the sidebar on its first section, one section per view", async () => {
  render(<App />);

  fireEvent.click(await screen.findByRole("link", { name: "Settings" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeDefined();
  expect(await screen.findByRole("heading", { level: 2, name: settingsLayout[0].title })).toBeDefined();
  expect(window.location.pathname).toBe(`/settings/${settingsLayout[0].id}`);
  expect(screen.getAllByRole("heading", { level: 2 })).toHaveLength(1);
});

test("every setting but the lists' color switches appears in exactly one section", async () => {
  render(<App />);
  fireEvent.click(await screen.findByRole("link", { name: "Settings" }));
  const shown: string[] = [];

  for (const section of settingsLayout) {
    // One section has no nav to switch with.
    if (settingsLayout.length > 1) fireEvent.click(within(await screen.findByRole("navigation", { name: "Settings sections" })).getByRole("link", { name: section.title }));
    await screen.findByRole("heading", { level: 2, name: section.title });
    for (const key of section.keys) {
      expect(await screen.findAllByLabelText(settingDefinitions[key].label)).toHaveLength(1);
      shown.push(key);
    }
  }

  const expected = Object.keys(settingDefinitions);
  expect(shown.sort()).toEqual(expected.sort());
});

test("a saved setting gets a toast without an Undo button", async () => {
  await openSettings();
  expect(accent()).toBe("White");

  await save("Blue");
  expect(accent()).toBe("Blue");

  const toast = screen.getByText("Changed Accent color").closest("li");
  if (!toast) throw new Error("toast not found");
  expect(within(toast).queryByRole("button", { name: "Undo" })).toBeNull();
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

test("on a phone the bare address opens the first section, with no back arrow, and tabs only when there is more than one section", async () => {
  vi.stubGlobal("fetch", api.fetch);
  vi.stubGlobal("innerWidth", 400);
  window.history.replaceState(null, "", "/settings");
  render(<App />);

  expect(await screen.findByRole("region", { name: settingsLayout[0].title })).toBeDefined();
  expect(window.location.pathname).toBe(`/settings/${settingsLayout[0].id}`);
  expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeDefined();
  expect(screen.queryByRole("navigation", { name: "Settings sections" }) !== null).toBe(settingsLayout.length > 1);
  expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  vi.unstubAllGlobals();
});
