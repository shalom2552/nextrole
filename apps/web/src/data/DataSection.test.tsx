import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { copy, type DataSummary, dataPath, deleteRecordsPath, emptyProfile, entityTypes, importPath, resetPath, settingDefinitions } from "@nextrole/shared";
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
  const requests: { method: string; url: string; body: unknown; signal: AbortSignal | null | undefined }[] = [];
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    const method = init?.method ?? "GET";
    requests.push({ method, url, body: init?.body, signal: init?.signal });
    if (method === "GET" && url === "/api/settings") return Response.json(settings);
    if (method === "GET" && url === dataPath) return Response.json(summary);
    if (method === "GET" && url === dashboardPath) return Response.json(defaultRead);
    if (method === "GET" && url === profilePath) return Response.json(emptyProfile);
    if (method === "POST" && [importPath, resetPath, deleteRecordsPath].includes(url)) {
      const answer = await wipe(init);
      if (answer.ok) settings.accentColor = "blue";
      return answer;
    }
    if (method === "POST" && url === "/api/changes/undo-latest") return Response.json({ nothing: copy.changes.undo.nothingToUndoError });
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

async function fact(tab: HTMLElement, label: string) {
  const storage = await within(tab).findByRole("region", { name: words.storage });
  return within(storage).queryByText(label)?.closest("[data-setting-row]")?.textContent?.slice(label.length) ?? null;
}

const records = backedUp.counts.reduce((total, { count }) => total + count, 0);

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

test("the tab shows a count per record type and the storage facts", async () => {
  serve({ ...backedUp, backup: { ...backedUp.backup, location: "/srv/nextrole/backups" } });
  const tab = await openTab();
  const counts = await within(tab).findByRole("region", { name: words.records });
  for (const [index, type] of entityTypes.entries()) {
    expect(within(counts).getByText(type.labels.title.many).closest("li")?.textContent).toBe(`${type.labels.title.many}${index + 3}`);
  }
  expect(within(counts).getAllByRole("listitem").at(-1)?.textContent).toBe(`${words.total}${records}`);
  expect(await fact(tab, words.databaseSize)).toBe("13.4 MB");
  expect(await fact(tab, words.lastBackup)).toMatch(new RegExp(`^${copy.common.when.today}`));
  expect(await fact(tab, words.backupFolder)).toBe("/srv/nextrole/backups");
});

test("with no backup the tab says so and names no folder", async () => {
  serve({ ...backedUp, backup: { at: null, location: null } });
  const tab = await openTab();
  expect(await fact(tab, words.lastBackup)).toBe(words.noBackup);
  expect(await fact(tab, words.backupFolder)).toBeNull();
});

function pick(dialog: HTMLElement, file: File) {
  const input = dialog.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error("no file input");
  fireEvent.change(input, { target: { files: [file] } });
}

test("Import opens a dialog that warns of the loss, sends only the chosen file, and keeps it after the server's refusal", async () => {
  const refusal = "Unknown table “widgets”.";
  serve(backedUp, () => Response.json({ message: refusal }, { status: 400 }));
  const tab = await openTab();
  const file = new File(['{"app":"nextrole"}'], "old.json", { type: "application/json" });

  fireEvent.click(await within(tab).findByRole("button", { name: words.import.button }));
  let dialog = await screen.findByRole("dialog", { name: words.import.dialogTitle });
  const warning = within(dialog).getByText(words.import.dialogBody(records));
  const chooser = within(dialog).getByRole("button", { name: new RegExp(copy.common.components.fileDrop.chooseInline(false)) });
  expect(chooser.getAttribute("aria-describedby")?.split(" ")).toContain(warning.id);
  pick(dialog, file);
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.cancel }));
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(api.sent(importPath)).toHaveLength(0);

  fireEvent.click(within(tab).getByRole("button", { name: words.import.button }));
  dialog = await screen.findByRole("dialog", { name: words.import.dialogTitle });
  pick(dialog, file);
  fireEvent.click(within(dialog).getByRole("button", { name: words.import.button }));
  expect(await screen.findByText(`${words.import.failed} ${refusal}`)).toBeDefined();
  expect(api.sent(importPath).map((request) => request.body)).toEqual([file]);
  expect(screen.getByRole("dialog", { name: words.import.dialogTitle })).toBe(dialog);
  expect(within(dialog).getByRole("button", { name: copy.common.components.fileDrop.remove("old.json") })).toBeDefined();
});

test("a wipe has no time limit, and one that ends in anything but a refusal still reads everything again", async () => {
  const answers: Wipe[] = [() => Response.json({ message: "Busy." }, { status: 409 }), () => new Response(null, { status: 500 }), () => Promise.reject(new TypeError("Failed to fetch"))];
  serve(backedUp, (init) => (answers.shift() ?? done)(init));
  const tab = await openTab();
  await fact(tab, words.databaseSize);
  const reads = () => api.requests.filter((request) => request.url === dataPath).length;
  const deleteAll = within(tab).getByRole("button", { name: words.deleteRecords.button });

  async function wipe() {
    const before = reads();
    const sent = api.sent(deleteRecordsPath).length;
    fireEvent.click(deleteAll);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: words.deleteRecords.button }));
    await waitFor(() => expect(api.sent(deleteRecordsPath)).toHaveLength(sent + 1));
    await waitFor(() => expect(deleteAll.getAttribute("aria-disabled")).toBeNull());
    return reads() - before;
  }

  expect(await wipe()).toBe(0);
  expect(await wipe()).toBeGreaterThan(0);
  expect(await wipe()).toBeGreaterThan(0);
  expect(api.sent(deleteRecordsPath).map((request) => request.signal)).toEqual([undefined, undefined, undefined]);
});

test("after a wipe every read is fresh, settings follow, and no old Undo is left", async () => {
  let answer: (response: Response) => void = () => {};
  serve(backedUp, () => new Promise<Response>((resolve) => (answer = resolve)));
  const tab = await openTab();
  await fact(tab, words.databaseSize);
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
