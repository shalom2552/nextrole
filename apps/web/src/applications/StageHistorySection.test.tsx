import { applicationType, copy, emptyEntityValues, type Option, optionLists, organizationType, type StageHistoryEntry } from "@nextrole/shared";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { fakeCustomFieldsApi } from "../custom-fields/fake-api";
import { fakeEntitiesApi, testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi } from "../views/fake-api";

const stage = (n: number, name: string, position: number): Option => ({ id: testId(n), name, position, color: testPalette[0]?.id as string, extras: { category: "open" } });
const stages = [stage(20, "Wishlist", 0), stage(21, "Applied", 1), stage(22, "Interviewing", 2)];
const [wishlist, applied, interviewing] = stages as [Option, Option, Option];
const role = (n: number, name: string, position: number): Option => ({ id: testId(n), name, position, color: testPalette[1]?.id as string, extras: {} });
const roles = [role(50, "Backend Engineer", 0), role(51, "Frontend Engineer", 1)];
const [backendRole, frontendRole] = roles as [Option, Option];

const acme = testRecord(1, { ...emptyEntityValues(organizationType), name: "Acme" });
const backend = testRecord(3, { ...emptyEntityValues(applicationType), organization: acme.id, role: backendRole.id, stage: applied.id });

const entry = (n: number, stageId: string, enteredAt: string): StageHistoryEntry => ({ id: testId(n), stageId, enteredAt });
const twoSteps = () => [entry(41, applied.id, "2026-11-05T10:00:00.000Z"), entry(40, wishlist.id, "2026-11-01T10:00:00.000Z")];

let api: ReturnType<typeof fakeEntitiesApi>;

function setup(history?: StageHistoryEntry[]) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), stages: structuredClone(stages), roles: structuredClone(roles) });
  api = fakeEntitiesApi({
    records: { organizations: [structuredClone(acme)], applications: [structuredClone(backend)] },
    fallback: async (url, init) =>
      url.startsWith("/api/changes") ? Response.json({ undone: { id: "x", label: "x" } }) : fakeViewsApi([], lists.fetch).fetch(url, init),
    stageHistory: history ? { [backend.id]: history } : {},
    lists: lists.lists,
  });
  vi.stubGlobal("fetch", fakeCustomFieldsApi([], api.fetch).fetch);
}

beforeEach(() => setup(twoSteps()));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});

async function openRecord() {
  window.history.replaceState(null, "", `/applications/${backend.id}`);
  render(<App />);
  return screen.findByRole("region", { name: copy.terms.stageHistory.title });
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const editPrefix = copy.records.stageHistory.editEntry("", "", "").split(",")[0] as string;
const editRow = new RegExp(`^${escapeRegExp(editPrefix)}`);
const editEntryOf = (name: string) => new RegExp(`^${escapeRegExp(editPrefix)}${escapeRegExp(name)}`);
const rows = (region: HTMLElement) => within(region).getAllByRole("button", { name: editRow });

test("sits in the page as a card under the note, not in the side panel", async () => {
  const region = await openRecord();

  expect(region.closest("[data-slot=record-panel]")).toBeNull();
  expect(document.querySelector("[data-slot=record-panel]")).not.toBeNull();
  const notes = screen.getByRole("textbox", { name: copy.terms.notes.title });
  expect(notes.compareDocumentPosition(region) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(region).getByRole("heading", { level: 2, name: copy.terms.stageHistory.title })).toBeDefined();
});

test("lists each entry newest first with its Stage and day, how long it lasted at the row's end", async () => {
  const region = await openRecord();

  await waitFor(() => expect(rows(region).map((row) => row.getAttribute("aria-label"))).toEqual([expect.stringMatching(editEntryOf("Applied")), expect.stringMatching(editEntryOf("Wishlist"))]));
  const [newest, older] = rows(region) as [HTMLElement, HTMLElement];
  expect(older.lastElementChild?.textContent).toMatch(/^4 days$/);
  expect(newest.lastElementChild?.textContent).toMatch(new RegExp(`${escapeRegExp(copy.records.stageHistory.soFar("").trim())}$`));
  expect(newest.textContent).toMatch(/2026/);
  expect(newest.textContent).not.toMatch(/\d:\d\d/);
});

test("adds a backdated entry", async () => {
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(2));

  fireEvent.click(within(region).getByRole("button", { name: copy.records.stageHistory.add }));
  const sheet = await screen.findByRole("dialog");
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.terms.stage.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: "Interviewing" }));
  fireEvent.change(within(sheet).getByLabelText(copy.records.stageHistory.date), { target: { value: "2026-11-03T09:30" } });
  fireEvent.click(within(sheet).getByRole("button", { name: copy.common.add }));

  await waitFor(() => expect(rows(region)).toHaveLength(3));
  const post = api.writes.find((write) => write.method === "POST");
  expect(post?.body).toEqual({ stageId: interviewing.id, enteredAt: new Date("2026-11-03T09:30").toISOString() });
  expect(rows(region)[1]?.getAttribute("aria-label")).toMatch(editEntryOf("Interviewing"));
});

test("refuses a future date at the field without sending it", async () => {
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(2));

  fireEvent.click(within(region).getByRole("button", { name: copy.records.stageHistory.add }));
  const sheet = await screen.findByRole("dialog");
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.terms.stage.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: "Interviewing" }));
  fireEvent.change(within(sheet).getByLabelText(copy.records.stageHistory.date), { target: { value: "2099-01-01T09:30" } });
  fireEvent.click(within(sheet).getByRole("button", { name: copy.common.add }));

  await waitFor(() => expect(within(sheet).getByLabelText(copy.records.stageHistory.date).getAttribute("aria-invalid")).toBe("true"));
  expect(within(sheet).getByRole("alert")).toBeDefined();
  expect(api.writes.some((write) => write.method === "POST")).toBe(false);
});

test("shows the api's refusal at the field when it comes back", async () => {
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(2));
  // The server's clock is behind the browser's: the api refuses what the page let through.
  const real = api.fetch.getMockImplementation() as typeof fetch;
  api.fetch.mockImplementation(async (url, init) =>
    init?.method === "POST"
      ? Response.json({ message: "Date can't be in the future.", errors: { enteredAt: "Date can't be in the future." } }, { status: 400 })
      : real(url, init),
  );

  fireEvent.click(within(region).getByRole("button", { name: copy.records.stageHistory.add }));
  const sheet = await screen.findByRole("dialog");
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.terms.stage.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: "Interviewing" }));
  fireEvent.click(within(sheet).getByRole("button", { name: copy.common.add }));

  await waitFor(() => expect(within(sheet).getByLabelText(copy.records.stageHistory.date).getAttribute("aria-invalid")).toBe("true"));
  expect(screen.getByRole("dialog")).toBeDefined();
});

test("an entry's Stage saves on its own and moves the record's Stage when it is the newest", async () => {
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(2));

  fireEvent.click(rows(region)[0] as HTMLElement);
  const sheet = await screen.findByRole("dialog");
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.terms.stage.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: "Interviewing" }));

  await waitFor(() => expect(api.writes.find((write) => write.method === "PATCH")?.body).toEqual({ stageId: interviewing.id }));
  // The open sheet hides the page from the accessibility tree.
  const header = screen.getAllByRole("combobox", { name: copy.terms.stage.title.one, hidden: true }).find((box) => !sheet.contains(box)) as HTMLElement;
  await waitFor(() => expect(header.textContent).toBe("Interviewing"));
});

test("deletes an entry, with Undo", async () => {
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(2));

  fireEvent.click(rows(region)[1] as HTMLElement);
  const sheet = await screen.findByRole("dialog");
  fireEvent.click(within(sheet).getByRole("button", { name: copy.common.delete }));

  await waitFor(() => expect(rows(region)).toHaveLength(1));
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
});

test("the only entry can't be deleted; its Delete stays focusable with the note that says why", async () => {
  setup([entry(40, applied.id, "2026-11-01T10:00:00.000Z")]);
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(1));

  fireEvent.click(rows(region)[0] as HTMLElement);
  const sheet = await screen.findByRole("dialog");
  const remove = within(sheet).getByRole("button", { name: copy.common.delete }) as HTMLButtonElement;

  expect(remove.disabled).toBe(false);
  expect(remove.getAttribute("aria-disabled")).toBe("true");
  expect(remove.getAttribute("aria-describedby")).toBeTruthy();
  fireEvent.click(remove);
  expect(api.writes.some((write) => write.method === "DELETE")).toBe(false);
});

test("after a delete, focus goes to the next row, or to Add when none follows", async () => {
  setup([entry(42, interviewing.id, "2026-11-08T10:00:00.000Z"), ...twoSteps()]);
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(3));

  fireEvent.click(rows(region)[0] as HTMLElement);
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: copy.common.delete }));
  await waitFor(() => expect(rows(region)).toHaveLength(2));
  await waitFor(() => expect(document.activeElement?.getAttribute("aria-label")).toMatch(editEntryOf("Applied")));

  fireEvent.click(rows(region)[1] as HTMLElement);
  fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: copy.common.delete }));
  await waitFor(() => expect(rows(region)).toHaveLength(1));
  await waitFor(() => expect(document.activeElement).toBe(within(region).getByRole("button", { name: copy.records.stageHistory.add })));
});

test("adding and editing share one form: boxed controls, a Stage picker that only picks", async () => {
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(2));

  fireEvent.click(within(region).getByRole("button", { name: copy.records.stageHistory.add }));
  const adding = await screen.findByRole("dialog");
  expect(within(adding).getByText(copy.records.stageHistory.description)).toBeDefined();
  const addRows = [...adding.querySelectorAll("[data-setting-row] label")].map((label) => label.textContent);
  fireEvent.keyDown(adding, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  fireEvent.click(rows(region)[0] as HTMLElement);
  const editing = await screen.findByRole("dialog");
  expect(within(editing).getByText(copy.records.stageHistory.description)).toBeDefined();
  expect([...editing.querySelectorAll("[data-setting-row] label")].map((label) => label.textContent)).toEqual(addRows);
  expect(editing.querySelector("[data-slot=inline-field]")).toBeNull();
  fireEvent.click(within(editing).getByRole("combobox", { name: copy.terms.stage.title.one }));
  await screen.findByRole("option", { name: "Interviewing" });
  expect(screen.queryByRole("option", { name: copy.optionLists.picker.editList })).toBeNull();
});

test("a required Stage's error sits under its row, not beside the control", async () => {
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(2));

  fireEvent.click(within(region).getByRole("button", { name: copy.records.stageHistory.add }));
  const sheet = await screen.findByRole("dialog");
  fireEvent.click(within(sheet).getByRole("button", { name: copy.common.add }));

  const error = await within(sheet).findByRole("alert");
  expect(error.closest("[data-setting-control]")).toBeNull();
  expect(error.closest("[data-setting-row]")).not.toBeNull();
});

test("an edit that moves the Application's Stage says so; one that does not shows no toast", async () => {
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(2));

  fireEvent.click(rows(region)[1] as HTMLElement);
  let sheet = await screen.findByRole("dialog");
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.terms.stage.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: "Interviewing" }));
  await waitFor(() => expect(api.writes.some((write) => write.method === "PATCH")).toBe(true));
  await waitFor(() => expect(within(sheet).getByRole("combobox", { name: copy.terms.stage.title.one }).textContent).toBe("Interviewing"));
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
  fireEvent.keyDown(sheet, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());

  fireEvent.click(rows(region)[0] as HTMLElement);
  sheet = await screen.findByRole("dialog");
  expect(within(sheet).getByText(copy.records.stageHistory.currentStage)).toBeDefined();
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.terms.stage.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: "Wishlist" }));
  await waitFor(() => expect(document.querySelector("[data-sonner-toast]")).not.toBeNull());
});

test("a Stage change on the record shows in the history without a reload", async () => {
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(2));

  fireEvent.click(await screen.findByRole("combobox", { name: copy.terms.stage.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: "Interviewing" }));

  await waitFor(() => expect(rows(region)).toHaveLength(3));
  expect(rows(region)[0]?.getAttribute("aria-label")).toMatch(editEntryOf("Interviewing"));
});

test("editing an entry's date moves it to its place in the list", async () => {
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(2));

  fireEvent.click(rows(region)[1] as HTMLElement);
  const sheet = await screen.findByRole("dialog");
  const date = within(sheet).getByLabelText(copy.records.stageHistory.date);
  act(() => date.focus());
  fireEvent.change(date, { target: { value: "2026-11-07T10:00" } });
  fireEvent.keyDown(date, { key: "Enter" });
  await waitFor(() => expect(api.writes.find((write) => write.method === "PATCH")?.body).toEqual({ enteredAt: new Date("2026-11-07T10:00").toISOString() }));
  expect(document.activeElement).toBe(date);
  fireEvent.keyDown(sheet, { key: "Escape" });

  await waitFor(() => expect(rows(region).map((row) => row.getAttribute("aria-label"))).toEqual([expect.stringMatching(editEntryOf("Wishlist")), expect.stringMatching(editEntryOf("Applied"))]));
});

test("a history write answered after an edit of another field does not put that field's older value back", async () => {
  const region = await openRecord();
  await waitFor(() => expect(rows(region)).toHaveLength(2));
  let release = () => {};
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  let saved = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method !== "PATCH") return saved ? Response.json({ message: "The server is busy." }, { status: 500 }) : api.fetch(url, init);
    saved = true;
    const answer = await api.fetch(url, init);
    if (url.includes("stage-history")) await held;
    return answer;
  });

  fireEvent.click(rows(region)[1] as HTMLElement);
  const sheet = await screen.findByRole("dialog");
  fireEvent.click(within(sheet).getByRole("combobox", { name: copy.terms.stage.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: "Interviewing" }));
  await waitFor(() => expect(api.writes.some((write) => write.url.includes("stage-history"))).toBe(true));
  fireEvent.keyDown(sheet, { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  fireEvent.click(screen.getByRole("combobox", { name: copy.terms.role.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: "Frontend Engineer" }));
  await waitFor(() => expect(api.writes.some((write) => (write.body as { role?: string } | undefined)?.role === frontendRole.id)).toBe(true));
  await act(async () => {
    release();
    await held;
  });

  await waitFor(() => expect(rows(region)[1]?.getAttribute("aria-label")).toMatch(editEntryOf("Interviewing")));
  expect(screen.getByRole("combobox", { name: copy.terms.role.title.one }).textContent).toBe("Frontend Engineer");
});
