import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { copy, type DataSummary, dataPath, emptyProfile, entityTypes, importPath, resetPath, settingDefinitions } from "@nextrole/shared";
import { App } from "../App";
import { dashboardPath } from "../dashboard/api";
import { defaultRead } from "../dashboard/fake-api";
import { profilePath } from "../profile/api";
import { showUndoToast } from "../undo/undo";

const words = copy.app.settings.data;

const backedUp: DataSummary = {
  counts: entityTypes.map((type, index) => ({ type: type.slug, count: index + 3 })),
  databaseBytes: 14_100_000,
  backup: { at: new Date().toISOString(), location: "./backups" },
};

type Wipe = (init?: RequestInit) => Response | Promise<Response>;

function fakeApi(summary: DataSummary, wipe: Wipe) {
  const settings: Record<string, unknown> = Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default]));
  const requests: { method: string; url: string; body: unknown }[] = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    requests.push({ method, url, body: init?.body });
    if (method === "GET" && url === "/api/settings") return Response.json(settings);
    if (method === "GET" && url === dataPath) return Response.json(summary);
    if (method === "GET" && url === dashboardPath) return Response.json(defaultRead);
    if (method === "GET" && url === profilePath) return Response.json(emptyProfile);
    if (method === "POST" && (url === importPath || url === resetPath)) {
      const answer = await wipe(init);
      if (answer.ok) settings.accentColor = "blue";
      return answer;
    }
    if (method === "POST" && url === "/api/changes/undo-latest") return Response.json({ message: copy.changes.undo.nothingToUndoError }, { status: 404 });
    return Response.json({ message: "not found" }, { status: 404 });
  });
  return { fetch, requests, sent: (url: string) => requests.filter((request) => request.method === "POST" && request.url === url) };
}

const done = () => Response.json({ data: null, change: null });

let api: ReturnType<typeof fakeApi>;

function serve(summary: DataSummary, wipe: Wipe = done) {
  api = fakeApi(summary, wipe);
  vi.stubGlobal("fetch", api.fetch);
}

const backupLine = async (tab: HTMLElement) =>
  (await within(tab).findByText((_, element) => element?.tagName === "P" && (element.textContent ?? "").startsWith(words.databaseSize))).textContent ?? "";

async function openTab() {
  window.history.replaceState(null, "", "/settings/data");
  render(<App />);
  return screen.findByRole("region", { name: words.title });
}

beforeEach(() => serve(backedUp));

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});

test("the tab shows a count per record type and the backup line", async () => {
  const tab = await openTab();
  for (const [index, type] of entityTypes.entries()) {
    const tile = (await within(tab).findByText(type.labels.title.many)).closest("li");
    expect(tile?.textContent).toBe(`${type.labels.title.many}${index + 3}`);
  }
  const line = await backupLine(tab);
  expect(line).toContain("14.1 MB");
  expect(line).toContain(`${words.lastBackup} ${copy.common.when.today}`);
  expect(line).toContain(`${words.backupFolder} ./backups`);
});

test("with no backup the line says so and names no folder", async () => {
  serve({ ...backedUp, backup: { at: null, location: null } });
  const tab = await openTab();
  const line = await backupLine(tab);
  expect(line).toContain(`${words.lastBackup} ${words.noBackup}`);
  expect(line).not.toContain(words.backupFolder);
});

function pick(file: File) {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("no file input");
  fireEvent.change(input, { target: { files: [file] } });
}

test("Import sends the picked file only after the confirm, and shows the server's refusal", async () => {
  const refusal = "Unknown table “widgets”.";
  serve(backedUp, () => Response.json({ message: refusal }, { status: 400 }));
  await openTab();
  const file = new File(['{"app":"nextrole"}'], "old.json", { type: "application/json" });

  pick(file);
  const dialog = await screen.findByRole("alertdialog", { name: words.import.confirmTitle });
  expect(dialog.textContent).toContain(words.import.confirmBody("old.json"));
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.cancel }));
  await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
  expect(api.sent(importPath)).toHaveLength(0);

  pick(file);
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: words.import.confirmButton }));
  expect(await screen.findByText(`${words.import.failed} ${refusal}`)).toBeDefined();
  expect(api.sent(importPath).map((request) => request.body)).toEqual([file]);
});

test("after a wipe every read is fresh, settings follow, and no old Undo is left", async () => {
  let answer: (response: Response) => void = () => {};
  serve(backedUp, () => new Promise<Response>((resolve) => (answer = resolve)));
  const tab = await openTab();
  await backupLine(tab);
  const undoOld = vi.fn();
  act(() => showUndoToast("Contact “Amit” deleted", undoOld, { outsideJournal: true }));
  const reads = api.requests.filter((request) => request.url === dataPath).length;

  const reset = within(tab).getByRole("button", { name: words.reset.button });
  fireEvent.click(reset);
  fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: words.reset.button }));
  await waitFor(() => expect(api.sent(resetPath)).toHaveLength(1));
  expect(reset.getAttribute("aria-disabled")).toBe("true");
  fireEvent.click(reset);
  expect(screen.queryByRole("alertdialog")).toBeNull();

  answer(done());
  expect(await screen.findByText(words.reset.done)).toBeDefined();
  await waitFor(() => expect(api.requests.filter((request) => request.url === dataPath).length).toBeGreaterThan(reads));
  const blue = settingDefinitions.accentColor.swatches.find((swatch) => swatch.value === "blue")?.color.dark;
  await waitFor(() => expect(document.documentElement.style.getPropertyValue("--primary-dark")).toBe(blue));
  await waitFor(() => expect(reset.getAttribute("aria-disabled")).toBeNull());

  fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
  expect(await screen.findByText(copy.changes.undo.nothingToUndoError)).toBeDefined();
  expect(undoOld).not.toHaveBeenCalled();
  expect(api.sent(resetPath)).toHaveLength(1);
});
