import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { optionListColorSettings, settingDefinitions } from "@jobtracker/shared";
import { App } from "../App";
import { settingsLayout } from "./layout";

interface Change {
  id: string;
  label: string;
  before: number;
}

function fakeApi() {
  const state = { journalRetentionDays: 30 };
  const journal: Change[] = [];
  const undone: (Change & { after: number })[] = [];
  const requests: string[] = [];

  function undo(change: Change | undefined) {
    if (!change) return Response.json({ message: "Nothing to undo." }, { status: 404 });
    journal.splice(journal.indexOf(change), 1);
    undone.push({ ...change, after: state.journalRetentionDays });
    state.journalRetentionDays = change.before;
    return Response.json({ undone: { id: change.id, label: change.label } });
  }

  function redo() {
    const change = undone.pop();
    if (!change) return Response.json({ message: "Nothing to redo." }, { status: 404 });
    journal.push(change);
    state.journalRetentionDays = change.after;
    return Response.json({ redone: { id: change.id, label: change.label } });
  }

  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    requests.push(`${method} ${url}`);
    if (method === "GET" && url === "/api/settings") return Response.json(state);
    if (method === "PATCH" && url === "/api/settings") {
      const change = { id: `c${journal.length + 1}`, label: "Changed Keep undo history", before: state.journalRetentionDays };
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
  fireEvent.click(within(await screen.findByRole("navigation", { name: "Settings sections" })).getByRole("link", { name: "Data" }));
  return (await screen.findByLabelText("Keep undo history")) as HTMLTextAreaElement;
}

async function save(field: HTMLTextAreaElement, value: string) {
  field.focus();
  fireEvent.change(field, { target: { value } });
  fireEvent.keyDown(field, { key: "Enter" });
  await screen.findByText("Changed Keep undo history");
}

const retention = () => (screen.getByLabelText("Keep undo history") as HTMLTextAreaElement).value;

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
  const nav = await screen.findByRole("navigation", { name: "Settings sections" });
  const shown: string[] = [];

  for (const section of settingsLayout) {
    fireEvent.click(within(nav).getByRole("link", { name: section.title }));
    await screen.findByRole("heading", { level: 2, name: section.title });
    for (const key of section.keys) {
      expect(await screen.findAllByLabelText(settingDefinitions[key].label)).toHaveLength(1);
      shown.push(key);
    }
  }

  const expected = Object.keys(settingDefinitions).filter((key) => !Object.hasOwn(optionListColorSettings, key));
  expect(shown.sort()).toEqual(expected.sort());
});

test("a saved setting gets a toast without an Undo button", async () => {
  const field = await openSettings();
  expect(field.value).toBe("30");

  await save(field, "45");
  expect(retention()).toBe("45");

  const toast = screen.getByText("Changed Keep undo history").closest("li");
  if (!toast) throw new Error("toast not found");
  expect(within(toast).queryByRole("button", { name: "Undo" })).toBeNull();
});

test("Ctrl+Z undoes the latest change", async () => {
  await save(await openSettings(), "45");

  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });

  expect(await screen.findByText("Undone: Changed Keep undo history")).toBeDefined();
  await waitFor(() => expect(retention()).toBe("30"));
  expect(api.requests).toContain("POST /api/changes/undo-latest");
});

test("Ctrl+Shift+Z redoes the change Ctrl+Z undid", async () => {
  await save(await openSettings(), "45");
  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  await waitFor(() => expect(retention()).toBe("30"));

  fireEvent.keyDown(document.body, { key: "Z", ctrlKey: true, shiftKey: true });

  expect(await screen.findByText("Redone: Changed Keep undo history")).toBeDefined();
  await waitFor(() => expect(retention()).toBe("45"));
  expect(api.requests).toContain("POST /api/changes/redo-latest");
});

test("Ctrl+Shift+Z with nothing to redo says so", async () => {
  await openSettings();

  fireEvent.keyDown(document.body, { key: "Z", ctrlKey: true, shiftKey: true });

  expect(await screen.findByText("Nothing to redo.")).toBeDefined();
});

test("Ctrl+Z inside a text field is left to the field", async () => {
  const field = await openSettings();

  fireEvent.keyDown(field, { key: "z", ctrlKey: true });

  expect(api.requests).not.toContain("POST /api/changes/undo-latest");
});

test("Ctrl+Z with nothing to undo says so", async () => {
  await openSettings();

  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });

  expect(await screen.findByText("Nothing to undo.")).toBeDefined();
});

test("leaving a setting being typed asks nothing: it saves on the way out", async () => {
  const field = await openSettings();
  field.focus();
  fireEvent.change(field, { target: { value: "45" } });

  const dashboard = screen.getByRole("link", { name: "Dashboard" });
  dashboard.focus();
  fireEvent.click(dashboard);

  expect(await screen.findByRole("heading", { level: 1, name: "Dashboard" })).toBeDefined();
  expect(screen.queryByRole("alertdialog")).toBeNull();
  await waitFor(() => expect(api.requests).toContain("PATCH /api/settings"));
});
