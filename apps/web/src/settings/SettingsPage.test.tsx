import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { settingDefinitions } from "@jobtracker/shared";
import { App } from "../App";

interface Change {
  id: string;
  label: string;
  before: number;
}

// A stand-in api: settings plus a change journal, as the real one behaves.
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
  return (await screen.findByLabelText("Keep undo history")) as HTMLInputElement;
}

async function save(field: HTMLInputElement, value: string) {
  fireEvent.change(field, { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Save" }));
  await screen.findByText("Changed Keep undo history");
}

const retention = () => (screen.getByLabelText("Keep undo history") as HTMLInputElement).value;

test("Settings opens from the sidebar, grouped in sections", async () => {
  render(<App />);

  fireEvent.click(await screen.findByRole("link", { name: "Settings" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Settings" })).toBeDefined();
  expect(await screen.findByRole("heading", { level: 2, name: "Data" })).toBeDefined();
  expect(screen.getByRole("heading", { level: 3, name: "Undo history" })).toBeDefined();
});

test("every setting appears on the page exactly once", async () => {
  await openSettings();

  for (const definition of Object.values(settingDefinitions)) {
    expect(screen.getAllByLabelText(definition.label)).toHaveLength(1);
  }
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

test("leaving with unsaved edits asks first", async () => {
  const field = await openSettings();
  fireEvent.change(field, { target: { value: "45" } });

  fireEvent.click(screen.getByRole("link", { name: "Dashboard" }));
  const dialog = await screen.findByRole("alertdialog", { name: "Discard unsaved changes?" });
  fireEvent.click(within(dialog).getByRole("button", { name: "Keep editing" }));

  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(retention()).toBe("45");

  fireEvent.click(screen.getByRole("link", { name: "Dashboard" }));
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard" }));

  expect(await screen.findByRole("heading", { level: 1, name: "Dashboard" })).toBeDefined();
  expect(api.requests).not.toContain("PATCH /api/settings");
});
