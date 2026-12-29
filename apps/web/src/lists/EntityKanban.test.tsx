import {
  applicationType,
  builtInViews,
  changeToast,
  copy,
  dayOf,
  defaultListState,
  emptyEntityValues,
  type EntityRecord,
  type Option,
  optionLists,
  organizationType,
  readDate,
  type SavedView,
  waitingStates,
} from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { columnHead, dragByKeys, mouseDrag, placeBoard, stubColumnHeight } from "../components/kanban-fixtures";
import { fakeCustomFieldsApi, testCustomField } from "../custom-fields/fake-api";
import { watchUndo } from "../entities/entity-pages-fixtures";
import { fakeEntitiesApi, testRecord } from "../entities/fake-api";
import { entityPageRoutes, webEntityParts } from "../entities/parts";
import { newPath, recordPath } from "../entities/paths";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { createAppRouter } from "../router";
import { UndoProvider } from "../undo/undo";
import { fakeViewsApi, testView } from "../views/fake-api";
import { EntityList } from "./EntityList";

const stage = (n: number, name: string, position: number, color: Option): Option => ({ id: testId(n), name, position, color: color.id, extras: { category: "open" } });
const [gray, red, blue] = testPalette as [Option, Option, Option];
const stages = [stage(22, "Saved", 2, gray), stage(20, "Applied", 0, red), stage(21, "Wishlist", 1, blue), stage(23, "Rejected", 4, gray), stage(24, "Accepted", 3, red)];
const [saved, applied, wishlist] = stages as [Option, Option, Option];
const stagesInOrder = ["Applied", "Wishlist", "Saved", "Accepted", "Rejected"];
const role = (n: number, name: string, position: number): Option => ({ id: testId(n), name, position, color: blue.id, extras: {} });
const roles = [role(50, "Backend Engineer", 0), role(51, "Data Engineer", 1)];
const [backendRole, dataRole] = roles as [Option, Option];

const organization = (n: number, name: string) => testRecord(n, { ...emptyEntityValues(organizationType), name });
const acme = organization(1, "Acme");
const bootcamp = organization(2, "Bootcamp");
const application = (n: number, of: EntityRecord, values: EntityRecord["values"]) => testRecord(n, { ...emptyEntityValues(applicationType), organization: of.id, ...values });
const backend = application(3, acme, { role: backendRole.id, stage: applied.id });
const data = application(4, bootcamp, { role: dataRole.id, stage: wishlist.id });

const acmeName = "Acme · Backend Engineer";
const pipeline = builtInViews.find((view) => view.key === "pipeline");
if (!pipeline) throw new Error("No Pipeline view.");
const pipelineView = testView(9, { name: pipeline.name, entityType: "applications", key: pipeline.key, state: pipeline.state });

let api: ReturnType<typeof fakeEntitiesApi>;
let optionApi: ReturnType<typeof fakeOptionListsApi>;
let restoreHeight: () => void = () => {};

function setup(
  applications: EntityRecord[] = [backend, data],
  definitions: Parameters<typeof fakeCustomFieldsApi>[0] = [],
  views: SavedView[] = [pipelineView],
  more: Record<string, Option[]> = {},
  usages: Record<string, number> = {},
) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), stages: structuredClone(stages), roles: structuredClone(roles), ...more }, usages);
  optionApi = lists;
  api = fakeEntitiesApi({
    records: { organizations: structuredClone([acme, bootcamp]), applications: structuredClone(applications) },
    fallback: fakeViewsApi(structuredClone(views), lists.fetch).fetch,
    lists: lists.lists,
  });
  vi.stubGlobal("fetch", fakeCustomFieldsApi(definitions, api.fetch).fetch);
}

beforeEach(() => {
  setup();
  restoreHeight = stubColumnHeight();
});

afterEach(() => {
  restoreHeight();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});

const json = (value: unknown) => encodeURIComponent(JSON.stringify(value));

const pages = [...entityPageRoutes([applicationType], webEntityParts), { path: "/board", load: async () => () => <EntityList type={applicationType} viewKey="pipeline" /> }];

function openAt(path: string) {
  const router = createAppRouter({ entityNav: { records: [], library: [] }, entityPages: pages });
  window.history.replaceState(null, "", path);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <RouterProvider router={router} />
      </UndoProvider>
    </QueryClientProvider>,
  );
  return router;
}

async function openBoard(search = "") {
  const router = openAt(`/applications?type=kanban${search}`);
  await waitFor(() => expect(document.querySelector("[data-slot=kanban-card]")).not.toBeNull());
  return router;
}

const board = () => document.querySelector<HTMLElement>("[data-slot=kanban]") as HTMLElement;

const warmUpTime = 9000;

beforeAll(async () => {
  setup();
  const restore = stubColumnHeight();
  openAt("/applications?type=kanban");
  await waitFor(() => expect(document.querySelector("[data-slot=kanban-card]")).not.toBeNull(), { timeout: warmUpTime });
  cleanup();
  restore();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
});

const columnNames = () =>
  within(board())
    .getAllByRole("list")
    .map((list) => document.getElementById(list.getAttribute("aria-labelledby")?.split(" ")[0] ?? "")?.textContent);

const column = (name: string) =>
  within(board())
    .getAllByRole("list")
    .find((list) => document.getElementById(list.getAttribute("aria-labelledby")?.split(" ")[0] ?? "")?.textContent === name) as HTMLElement;

const stateNames = waitingStates.values.map(({ label }) => label);
const withoutState = (card: HTMLElement) => stateNames.reduce((text, name) => text.replace(name, ""), card.textContent ?? "");
const cardsIn = (name: string) => within(column(name)).queryAllByRole("link").map(withoutState);

const newIn = (column: string) => copy.lists.kanban.newIn(copy.terms.application, column);
const newHeading = () => screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.application) });
const newHref = (column: string) => screen.getByRole("link", { name: newIn(column) }).getAttribute("href");

const patches = () => api.writes.filter((write) => write.method === "PATCH");

test("columns are the Stages in their order, each with its own color's dot, empty ones kept, no column for no Stage, and no selection", async () => {
  await openBoard();

  expect(columnNames()).toEqual(stagesInOrder);
  const dots = [...board().querySelectorAll("[data-slot=kanban-column]")].map((one) => (one.querySelector("[data-slot=color-dot]") as HTMLElement | null)?.style.cssText);
  expect(dots.every((dot) => dot?.includes("--option-color"))).toBe(true);
  expect(dots[0]).toContain(red.color);
  expect(dots[1]).toContain(blue.color);
  expect(cardsIn("Applied")).toEqual(["AcmeBackend Engineer"]);
  expect(cardsIn("Saved")).toEqual([]);
  expect(screen.queryAllByRole("checkbox")).toEqual([]);
  expect(screen.queryByRole("toolbar")).toBeNull();
});

test("a board by an optional list with no colors draws no dots, keeps a column for no value, and offers New there with the field empty", async () => {
  await openBoard("&group=role");

  const none = copy.lists.state.noValue(copy.terms.role.title.one);
  expect(columnNames()).toEqual(["Backend Engineer", "Data Engineer", none]);
  expect(board().querySelector("[data-slot=color-dot]")).toBeNull();
  expect(newHref("Data Engineer")).toBe(`${newPath(applicationType)}?role=${dataRole.id}`);
  expect(newHref(none)).toBe(newPath(applicationType));
});

test("a board by a list with its Color switch on draws each column's dot, and its cards stay plain", async () => {
  optionApi.settings.rolesColor = true;
  await openBoard("&group=role");

  await waitFor(() => expect(column("Backend Engineer").closest("[data-slot=kanban-column]")?.querySelector("[data-slot=color-dot]")).not.toBeNull());
  const dots = [...board().querySelectorAll("[data-slot=kanban-column]")].map((one) => (one.querySelector("[data-slot=color-dot]") as HTMLElement | null)?.style.cssText);
  expect(dots.slice(0, 2).every((dot) => dot?.includes(blue.color))).toBe(true);
  expect(board().querySelector("[data-slot=kanban-card] [data-slot=color-dot]")).toBeNull();
});

test("a card shows its record's name, second line and Needs You state, not the value it is grouped by, and links to its record", async () => {
  const due = { at: new Date(Date.now() - 1000).toISOString(), timed: true, note: null };
  setup([{ ...backend, values: { ...backend.values, followUp: due } }, data]);
  await openBoard();

  const card = within(column("Applied")).getByRole("link");
  expect(within(card).getByText("Acme")).toBeDefined();
  expect(within(card).getByText("Backend Engineer")).toBeDefined();
  expect(within(card).queryByText("Applied")).toBeNull();
  expect(stateNames.filter((name) => within(card).queryByText(name))).toHaveLength(1);
  expect(card.getAttribute("href")).toBe(recordPath(applicationType, backend.id));
});

test("a card with no second line keeps its place for one, so every card is one height", async () => {
  setup([backend, application(5, bootcamp, { stage: applied.id })]);
  await openBoard();

  const bare = within(column("Applied")).getByRole("link", { name: /^Bootcamp/ });
  const kept = [...bare.querySelectorAll("[data-none]")];
  expect(kept.map((line) => [line.getAttribute("data-none"), line.textContent])).toEqual([[copy.records.page.noRole, ""]]);
});

test("a card with no Needs You state keeps the line's place so every card is one height", async () => {
  const lost = stages.map((one) => (one.name === "Rejected" ? { ...one, extras: { category: "lost" } } : one));
  const rejectedId = stages.find((one) => one.name === "Rejected")?.id;
  const due = { at: new Date(Date.now() - 1000).toISOString(), timed: true, note: null };
  const dueOne = application(6, acme, { role: dataRole.id, stage: saved.id, followUp: due });
  setup([backend, dueOne, application(5, bootcamp, { role: dataRole.id, stage: rejectedId, followUp: due })], [], [pipelineView], { stages: structuredClone(lost) });
  await openBoard();

  const card = (name: string) => within(column(name)).getByRole("link");
  await waitFor(() => expect(stateNames.filter((state) => within(card("Saved")).queryByText(state))).toHaveLength(1));
  expect(stateNames.filter((state) => within(card("Rejected")).queryByText(state))).toEqual([]);
  const lines = (name: string) => card(name).querySelectorAll(".min-h-lh").length;
  expect(lines("Rejected")).toBe(lines("Saved"));
});

test("a keyboard move shows the card in its new column before the answer comes, and sends one write of the new Stage", async () => {
  let answer = () => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") await held;
    return served(url, init);
  });
  await openBoard();

  await dragByKeys(within(column("Applied")).getByRole("link"), ["Space", "ArrowRight", "Space"]);

  await waitFor(() => expect(cardsIn("Wishlist")).toContain("AcmeBackend Engineer"));
  expect(cardsIn("Applied")).toEqual([]);
  await act(async () => answer());
  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: `/api/entities/applications/${backend.id}`, body: { stage: wishlist.id } }]));
  expect(cardsIn("Wishlist")).toContain("AcmeBackend Engineer");
  expect(cardsIn("Applied")).toEqual([]);
});

test("a card dragged to another column says the record moved, with Undo, and Undo takes back that change by its id", async () => {
  await openBoard();
  const watched = watchUndo();

  await dragByKeys(within(column("Applied")).getByRole("link"), ["Space", "ArrowRight", "Space"]);

  const toast = (await screen.findByText(changeToast({ kind: "moved", thing: applicationType.labels }) as string)).closest("li") as HTMLElement;
  fireEvent.click(within(toast).getByRole("button", { name: copy.app.undo.button }));
  await waitFor(() => expect(watched.undone).toEqual(watched.written));
  expect(watched.written).toHaveLength(1);
});

test("a Stage column moved saves the new order and says the Stages were reordered, with Undo", async () => {
  await openBoard();
  await chooseInColumn("Applied", copy.lists.board.moveRight);

  expect(await screen.findByText(changeToast({ kind: "reordered", thing: copy.terms.stage }) as string)).toBeDefined();
  expect(screen.getByRole("button", { name: copy.app.undo.button })).toBeDefined();
});

test("a move that fails puts the card back and says what failed", async () => {
  const served = globalThis.fetch;
  const refusal = copy.server.records.noRecordError(copy.terms.application);
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (init?.method === "PATCH" ? Response.json({ message: refusal }, { status: 409 }) : served(url, init)));
  await openBoard();

  await dragByKeys(within(column("Applied")).getByRole("link"), ["Space", "ArrowRight", "Space"]);

  expect(await screen.findByText(`${copy.lists.kanban.moveError(acmeName)} ${refusal}`)).toBeTruthy();
  await waitFor(() => expect(cardsIn("Applied")).toEqual(["AcmeBackend Engineer"]));
  expect(cardsIn("Wishlist")).toEqual(["BootcampData Engineer"]);
});

test.each([
  ["a search", "&q=Bootcamp"],
  ["a filter on another field", `&filters=${json([{ field: "role", type: "options", ids: [dataRole.id] }])}`],
])("%s hides the cards it leaves out and keeps every column", async (_, search) => {
  await openBoard(search);

  expect(columnNames()).toEqual(stagesInOrder);
  expect(cardsIn("Applied")).toEqual([]);
  expect(cardsIn("Wishlist")).toEqual(["BootcampData Engineer"]);
});

test("a filter on the grouped field hides the columns it leaves out", async () => {
  await openBoard(`&filters=${json([{ field: "stage", type: "options", ids: [saved.id, applied.id] }])}`);

  expect(columnNames()).toEqual(["Applied", "Saved"]);
});

test("unchecked and empty columns leave the board, and the toolbar counts them once each", async () => {
  await openBoard(`&hide=${json([applied.id, saved.id])}&empty=true`);

  expect(columnNames()).toEqual(["Wishlist"]);
  expect(document.querySelector("[data-slot=hidden-count]")?.textContent).toBe(copy.lists.board.hidden(4));
});

test("with every column holding cards hidden the board says so, not that nothing matches, and Show All brings them back and keeps focus in the search box", async () => {
  openAt(`/applications?type=kanban&hide=${json([applied.id, wishlist.id])}&empty=true`);

  const showAll = await screen.findByRole("button", { name: copy.lists.board.showAll });
  expect(screen.queryByText(copy.lists.empty.noMatches)).toBeNull();
  fireEvent.click(showAll);

  await waitFor(() => expect(cardsIn("Applied")).toEqual(["AcmeBackend Engineer"]));
  expect(columnNames()).toEqual(stagesInOrder);
  expect(document.activeElement).toBe(screen.getByRole("textbox", { name: copy.lists.search.label }));
});

test("on a phone, Show All on a board with every column hidden puts focus on the first column's menu", async () => {
  const width = window.innerWidth;
  window.innerWidth = 390;
  try {
    openAt(`/applications?type=kanban&hide=${json([applied.id, wishlist.id])}&empty=true`);
    fireEvent.click(await screen.findByRole("button", { name: copy.lists.board.showAll }));

    await waitFor(() => expect(document.activeElement).toBe(columnMenuButton("Applied")));
  } finally {
    window.innerWidth = width;
  }
});

test("when search hides every card the board gives way to the no-matches message with Clear", async () => {
  openAt("/applications?type=kanban&q=nothing-like-this");

  expect(await screen.findByRole("button", { name: copy.lists.empty.clear("search") })).toBeDefined();
  expect(board()).toBeNull();
});

test("with no records at all the board gives way to the empty state, whose New is the only one", async () => {
  setup([]);
  openAt("/applications?type=kanban");

  expect(await screen.findByText(copy.lists.empty.none(copy.terms.application.title.many))).toBeDefined();
  expect(board()).toBeNull();
  expect(screen.getAllByRole("link", { name: copy.records.page.new(copy.terms.application) })).toHaveLength(1);
});

const radio = (name: string) => screen.getByRole("radio", { name });
const tableLoaded = () => screen.findByRole("checkbox", { name: copy.common.components.selectRow(acmeName) });

async function openTable() {
  openAt("/applications");
  await tableLoaded();
}

test("Table, then Kanban by keyboard, then Table by click keeps focus on the switch, writes no group, leaves the view unchanged and clears what was selected", async () => {
  await openTable();
  fireEvent.click(screen.getByRole("checkbox", { name: copy.common.components.selectRow(acmeName) }));
  expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(1) })).toBeDefined();

  const table = radio(copy.lists.viewType.table);
  act(() => table.focus());
  fireEvent.keyDown(table, { key: "ArrowRight" });
  await waitFor(() => expect(board()).not.toBeNull());
  expect(document.activeElement).toBe(radio(copy.lists.viewType.kanban));
  expect(columnNames()).toEqual(stagesInOrder);
  expect(new URLSearchParams(window.location.search).has("group")).toBe(false);

  act(() => table.focus());
  fireEvent.click(table);
  const box = await tableLoaded();
  expect(document.activeElement).toBe(table);
  expect(window.location.search).toBe("");
  expect(screen.queryByRole("button", { name: copy.lists.views.resetChanges })).toBeNull();
  expect(box.getAttribute("aria-checked")).toBe("false");
  expect(screen.queryByRole("toolbar")).toBeNull();
});

test("a saved board with no stored group opens on the type's default field, unchanged", async () => {
  const savedBoard = testView(10, { name: "Board", entityType: "applications", state: { ...defaultListState(applicationType), viewType: "kanban" } });
  setup(undefined, [], [pipelineView, savedBoard]);
  openAt(`/applications?view=${savedBoard.id}`);

  await waitFor(() => expect(board()).not.toBeNull());
  expect(columnNames()).toEqual(stagesInOrder);
  expect(screen.queryByRole("button", { name: copy.lists.views.resetChanges })).toBeNull();
});

test("a fixed view waits for its saved row, then shows its board with no tabs and no view type switch", async () => {
  let answer = () => {};
  const held = new Promise<void>((resolve) => {
    answer = resolve;
  });
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (url.startsWith("/api/views")) await held;
    return served(url, init);
  });
  openAt("/board");

  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith("/api/entities/applications", expect.anything()));
  expect(board()).toBeNull();
  await act(async () => answer());

  await waitFor(() => expect(board()).not.toBeNull());
  expect(columnNames()).toEqual(stagesInOrder);
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("radiogroup", { name: copy.lists.viewType.label })).toBeNull();
});

test("on a fixed view a change that could not be kept offers Reset, which hands focus to the search box", async () => {
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    init?.method === "PATCH" && url.startsWith("/api/views/") ? Response.json({ message: "Refused." }, { status: 409 }) : served(url, init),
  );
  openAt(`/board?sort=${encodeURIComponent(JSON.stringify({ field: "role", direction: "asc" }))}`);

  const reset = await screen.findByRole("button", { name: copy.lists.views.resetChanges });
  act(() => reset.focus());
  fireEvent.click(reset);

  await waitFor(() => expect(screen.queryByRole("button", { name: copy.lists.views.resetChanges })).toBeNull());
  expect(document.activeElement).toBe(screen.getByRole("textbox", { name: copy.lists.search.label }));
});

test("every Stage column has a New link that opens New on its Stage, none for no Stage, though cards sit there", async () => {
  setup([backend, application(6, bootcamp, { stage: null })]);
  await openBoard();

  expect(stagesInOrder.map((name) => screen.getAllByRole("link", { name: newIn(name) }).length)).toEqual(stagesInOrder.map(() => 1));
  expect(newHref("Saved")).toBe(`${newPath(applicationType)}?stage=${saved.id}`);
  const none = copy.lists.state.noValue(copy.terms.stage.title.one);
  expect(columnNames()).toContain(none);
  expect(screen.queryByRole("link", { name: newIn(none) })).toBeNull();
});

test("the Stage set from a column can still be changed, and Cancel goes back to the board", async () => {
  await openBoard();

  fireEvent.click(screen.getByRole("link", { name: newIn("Saved") }));
  await newHeading();
  await waitFor(() => expect(screen.getByRole("combobox", { name: copy.terms.stage.title.one }).textContent).toBe("Saved"));
  fireEvent.click(screen.getByRole("combobox", { name: copy.terms.stage.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: /Wishlist/ }));
  await waitFor(() => expect(screen.getByRole("combobox", { name: copy.terms.stage.title.one }).textContent).toBe("Wishlist"));

  fireEvent.click(screen.getByRole("button", { name: copy.common.cancel }));
  const confirm = await screen.findByRole("alertdialog", { name: copy.common.components.discardChanges.title });
  fireEvent.click(within(confirm).getByRole("button", { name: copy.common.components.discardChanges.confirmButton }));

  await waitFor(() => expect(board()).not.toBeNull());
  expect(api.writes).toEqual([]);
});

test("on a board by a checkbox, New in the checked column opens New with it checked, and in the other unchecked", async () => {
  const remote = testCustomField(70, { entityType: "applications", label: "Remote", kind: "checkbox" });
  setup([backend, data], [remote]);
  await openBoard(`&group=${remote.id}`);

  expect(newHref(copy.lists.filter.checked)).toBe(`${newPath(applicationType)}?${remote.id}=true`);
  expect(newHref(copy.lists.filter.notChecked)).toBe(`${newPath(applicationType)}?${remote.id}=false`);
});

test("a Pipeline card shows its fields with Show on Cards on joined on one line by default, drops that line when both are empty, and Card Fields changes it", async () => {
  const source = testCustomField(71, { entityType: "applications", label: copy.starter.fields.source, kind: "list", list: "locations", several: false, showOnCards: true });
  const referrer = testCustomField(72, { entityType: "applications", label: copy.starter.fields.referrer, kind: "relation", target: "organizations", several: false, showOnCards: true });
  const referral: Option = { id: testId(80), name: "Referral", position: 0, color: gray.id, extras: {} };
  const referred = { ...backend, values: { ...backend.values, [source.id]: referral.id, [referrer.id]: bootcamp.id } };
  setup([referred, data], [source, referrer], [pipelineView], { locations: [referral] });
  openAt("/board");
  const lines = () => [...document.querySelectorAll("[data-slot=card-fields]")].map((line) => line.textContent);
  await waitFor(() => expect(lines()).toEqual([`Referral${copy.lists.board.cardJoin}Bootcamp`]));
  expect(cardsIn("Applied")).toEqual([`AcmeBackend EngineerReferral${copy.lists.board.cardJoin}Bootcamp`]);

  fireEvent.click(screen.getByRole("button", { name: copy.lists.display.title }));
  const panel = await screen.findByRole("menu", { name: copy.lists.display.title });
  fireEvent.click(within(panel).getByRole("menuitem", { name: new RegExp(`^${copy.lists.board.cardFields}, `) }));
  fireEvent.click(await screen.findByRole("menuitemcheckbox", { name: copy.starter.fields.source }));
  await waitFor(() => expect(lines()).toEqual(["Bootcamp"]));
});

test("Show on Cards puts a field on every board left at its default Card Fields, but not on a view that chose its own", async () => {
  const contact = testCustomField(74, { entityType: "applications", label: "Recruiter Email", kind: "email", showOnCards: true });
  const quiet = testCustomField(75, { entityType: "applications", label: copy.starter.fields.source, kind: "text" });
  const emailed = { ...backend, values: { ...backend.values, [contact.id]: "ana@acme.example", [quiet.id]: "Referral" } };
  const chosen = testView(11, { name: "Chosen", entityType: "applications", state: { ...defaultListState(applicationType), viewType: "kanban", cardFields: ["role", quiet.id] } });
  setup([emailed, data], [contact, quiet], [pipelineView, chosen]);
  const lines = () => [...document.querySelectorAll("[data-slot=card-fields]")].map((line) => line.textContent);

  openAt("/board");
  await waitFor(() => expect(lines()).toEqual(["ana@acme.example"]));
  cleanup();

  openAt(`/applications?view=${chosen.id}`);
  await waitFor(() => expect(lines()).toEqual(["Referral"]));
});

test("a date on a card's fields line is led by its field's name, so it cannot be taken for another date", async () => {
  const deadline = testCustomField(73, { entityType: "applications", label: "Deadline", kind: "date", time: false });
  const due = { ...backend, values: { ...backend.values, [deadline.id]: "2026-11-21" } };
  setup([due, data], [deadline]);
  await openBoard(`&card=${encodeURIComponent(JSON.stringify(["role", deadline.id]))}`);

  await waitFor(() => expect(document.querySelector("[data-slot=card-fields]")?.textContent).toBe(`Deadline ${readDate("2026-11-21", dayOf(new Date()))}`));
});

test("a number on a card's fields line is led by its field's name, alone or joined with other fields", async () => {
  const score = testCustomField(76, { entityType: "applications", label: "Excitement Score", kind: "number", min: null, max: null });
  const note = testCustomField(77, { entityType: "applications", label: "Note", kind: "text" });
  const rated = { ...backend, values: { ...backend.values, [score.id]: 1200, [note.id]: "Warm" } };
  const scored = { ...data, values: { ...data.values, [score.id]: 4 } };
  setup([rated, scored], [score, note]);
  await openBoard(`&card=${encodeURIComponent(JSON.stringify([note.id, score.id]))}`);

  await waitFor(() =>
    expect([...document.querySelectorAll("[data-slot=card-fields]")].map((line) => line.textContent)).toEqual([
      `${copy.lists.board.cardLabeled("Excitement Score", (1200).toLocaleString())}${copy.lists.board.cardJoin}Warm`,
      copy.lists.board.cardLabeled("Excitement Score", "4"),
    ]),
  );
});

test("a list page's board has no page menu", async () => {
  await openBoard();

  expect(screen.queryByRole("button", { name: copy.common.moreActions })).toBeNull();
});

const columnMenuButton = (name: string) => screen.getByRole("button", { name: copy.lists.board.columnActions(name) });

async function openColumnMenu(name: string) {
  fireEvent.click(columnMenuButton(name));
  return screen.findByRole("menu");
}

async function chooseInColumn(name: string, item: string) {
  fireEvent.click(within(await openColumnMenu(name)).getByRole("menuitem", { name: item }));
  await waitFor(() => expect(screen.queryByRole("menu")).toBeNull());
}

const savedOrder = () => optionApi.saves.at(-1)?.body.options.map((option) => option.name);

test("a Stage column's menu has Rename, Change Color, Category, the moves, Hide, Edit Stages and Delete; the first column cannot move left", async () => {
  await openBoard();

  const menu = await openColumnMenu("Applied");
  expect(
    within(menu)
      .getAllByRole("menuitem")
      .map((item) => [item.textContent, item.getAttribute("aria-disabled") === "true"]),
  ).toEqual([
    [copy.lists.board.rename, false],
    [copy.optionLists.colors.change, false],
    [copy.lists.board.moveLeft, true],
    [copy.lists.board.moveRight, false],
    [copy.lists.board.hide, false],
    [copy.lists.board.editList(copy.optionLists.stages.title), false],
    [copy.common.delete, false],
  ]);
  const category = within(menu).getByRole("group", { name: copy.optionLists.stages.categoryLabel });
  expect(within(category).getByRole("menuitemradio", { checked: true }).textContent).toBe(copy.optionLists.fixed.stageCategories.open);
  expect(
    within(menu)
      .getByRole("menuitem", { name: copy.lists.board.editList(copy.optionLists.stages.title) })
      .getAttribute("href"),
  ).toBe("/fields/stages");
});

test("Move Right shows the new order at once, saves the Stages in that order as one write, and keeps focus on the column's menu", async () => {
  await openBoard();

  await chooseInColumn("Applied", copy.lists.board.moveRight);

  expect(columnNames()).toEqual(["Wishlist", "Applied", "Saved", "Accepted", "Rejected"]);
  await waitFor(() => expect(optionApi.saves).toHaveLength(1));
  expect(savedOrder()).toEqual(["Wishlist", "Applied", "Saved", "Accepted", "Rejected"]);
  await waitFor(() => expect(document.activeElement).toBe(columnMenuButton("Applied")));
});

test("with a hidden Stage between, Move Left passes the column shown next to it", async () => {
  await openBoard(`&hide=${json([wishlist.id])}`);
  expect(columnNames()).toEqual(["Applied", "Saved", "Accepted", "Rejected"]);

  await chooseInColumn("Saved", copy.lists.board.moveLeft);

  expect(columnNames()).toEqual(["Saved", "Applied", "Accepted", "Rejected"]);
  await waitFor(() => expect(savedOrder()).toEqual(["Saved", "Applied", "Wishlist", "Accepted", "Rejected"]));
});

test("Hide takes the column off the board and the toolbar counts it", async () => {
  await openBoard();

  await chooseInColumn("Saved", copy.lists.board.hide);

  await waitFor(() => expect(columnNames()).toEqual(["Applied", "Wishlist", "Accepted", "Rejected"]));
  expect(document.querySelector("[data-slot=hidden-count]")?.textContent).toBe(copy.lists.board.hidden(1));
});

test("Delete of an unused Stage goes at once with Undo on its toast; of one in use it asks for a replacement first", async () => {
  setup(undefined, undefined, undefined, undefined, { [applied.id]: 1 });
  await openBoard();

  await chooseInColumn("Saved", copy.common.delete);
  await waitFor(() => expect(columnNames()).toEqual(["Applied", "Wishlist", "Accepted", "Rejected"]));
  expect(await screen.findByRole("button", { name: copy.app.undo.button })).toBeDefined();
  await waitFor(() => expect(optionApi.saves.at(-1)?.body.deleted).toEqual([saved.id]));

  await chooseInColumn("Applied", copy.common.delete);
  const dialog = await screen.findByRole("alertdialog");
  expect(within(dialog).getByRole("combobox", { name: copy.optionLists.deleteOption.replacementLabel })).toBeDefined();
  expect(screen.getByRole("button", { name: copy.lists.board.columnActions("Applied"), hidden: true })).toBeDefined();
});

test("a checkbox column and the column for no value have Hide alone", async () => {
  const remote = testCustomField(70, { entityType: "applications", label: "Remote", kind: "checkbox" });
  setup([backend, data], [remote]);
  await openBoard(`&group=${remote.id}`);

  const menu = await openColumnMenu(copy.lists.filter.checked);
  expect(
    within(menu)
      .getAllByRole("menuitem")
      .map((item) => item.textContent),
  ).toEqual([copy.lists.board.hide]);
});

const renameBox = () => screen.getByRole("textbox", { name: copy.optionLists.name });

test("Rename edits the column's name in place: Enter saves it in one write with no toast, and focus goes back to the column's menu", async () => {
  await openBoard();

  await chooseInColumn("Saved", copy.lists.board.rename);
  const box = renameBox();
  expect(document.activeElement).toBe(box);
  fireEvent.change(box, { target: { value: "Shortlist" } });
  fireEvent.keyDown(box, { key: "Enter" });

  await waitFor(() => expect(columnNames()).toContain("Shortlist"));
  expect(optionApi.saves.map((save) => save.body.options.find((option) => option.id === saved.id)?.name)).toEqual(["Shortlist"]);
  await waitFor(() => expect(document.activeElement).toBe(columnMenuButton("Shortlist")));
  expect(screen.queryByRole("button", { name: copy.app.undo.button })).toBeNull();
});

test("a name another Stage has shows its error at the field and keeps the text; Escape puts the name back", async () => {
  await openBoard();

  await chooseInColumn("Saved", copy.lists.board.rename);
  fireEvent.change(renameBox(), { target: { value: "APPLIED" } });
  fireEvent.keyDown(renameBox(), { key: "Enter" });

  expect(await screen.findByText(copy.optionLists.errors.nameTaken(copy.terms.stage, "APPLIED"))).toBeDefined();
  expect((renameBox() as HTMLTextAreaElement).value).toBe("APPLIED");
  fireEvent.keyDown(renameBox(), { key: "Escape" });

  await waitFor(() => expect(screen.queryByRole("textbox", { name: copy.optionLists.name })).toBeNull());
  expect(columnNames()).toContain("Saved");
  expect(optionApi.saves).toEqual([]);
  await waitFor(() => expect(document.activeElement).toBe(columnMenuButton("Saved")));
});

test("Change Color in a Stage column's menu updates the color in one write with no toast", async () => {
  await openBoard();

  await chooseInColumn("Applied", copy.optionLists.colors.change);
  const swatches = await screen.findByRole("radiogroup", { name: copy.optionLists.colors.pickerLabel });
  fireEvent.click(within(swatches).getByRole("radio", { name: blue.name }));

  await waitFor(() => expect(optionApi.saves).toHaveLength(1));
  expect(optionApi.saves[0]?.body.options.find((option) => option.id === applied.id)?.color).toBe(blue.id);
  expect(document.querySelector("[data-sonner-toast]")).toBeNull();
});

test("Category changes the Stage's category; one that would leave no open Stage is refused with a toast that says what failed, then why", async () => {
  const lost = { category: "lost" };
  setup(undefined, undefined, undefined, { stages: stages.map((one) => (one.id === applied.id || one.id === saved.id ? one : { ...one, extras: lost })) });
  await openBoard();

  fireEvent.click(within(await openColumnMenu("Saved")).getByRole("menuitemradio", { name: copy.optionLists.fixed.stageCategories.won }));
  await waitFor(() => expect(optionApi.saves.at(-1)?.body.options.find((option) => option.id === saved.id)?.extras).toEqual({ category: "won" }));

  fireEvent.click(within(await openColumnMenu("Applied")).getByRole("menuitemradio", { name: copy.optionLists.fixed.stageCategories.lost }));
  expect(await screen.findByText(`${copy.lists.board.choiceError("Applied")} ${copy.optionLists.stages.rule}`)).toBeTruthy();
  expect(optionApi.saves).toHaveLength(1);
});

test("after Hide, focus goes to the menu of the column that took its place", async () => {
  await openBoard();

  await chooseInColumn("Saved", copy.lists.board.hide);

  await waitFor(() => expect(document.activeElement).toBe(columnMenuButton("Accepted")));
});

test("a Stage column's head dragged onto another column saves the Stages in the board's new order", async () => {
  await openBoard();
  placeBoard();
  await mouseDrag(columnHead("Applied"), 100, 750);

  expect(columnNames()).toEqual(["Wishlist", "Saved", "Applied", "Accepted", "Rejected"]);
  await waitFor(() => expect(savedOrder()).toEqual(["Wishlist", "Saved", "Applied", "Accepted", "Rejected"]));
});

test("a Stage deleted with a replacement moves its cards into the replacement's column at once, before the records are read again", async () => {
  setup(undefined, undefined, undefined, undefined, { [applied.id]: 1 });
  const served = globalThis.fetch;
  let deleted = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") deleted = true;
    if (deleted && url.startsWith("/api/entities/applications") && (init?.method ?? "GET") === "GET") return Response.json({ message: "The server is busy." }, { status: 503 });
    return served(url, init);
  });
  await openBoard();

  await chooseInColumn("Applied", copy.common.delete);
  const dialog = await screen.findByRole("alertdialog");
  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.optionLists.deleteOption.replacementLabel }));
  fireEvent.click(await screen.findByRole("option", { name: "Saved" }));
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.delete }));

  await waitFor(() => expect(cardsIn("Saved")).toEqual(["AcmeBackend Engineer"]));
  expect(columnNames()).toEqual(["Wishlist", "Saved", "Accepted", "Rejected"]);
});

async function deleteInto(name: string, into: string) {
  await chooseInColumn(name, copy.common.delete);
  const dialog = await screen.findByRole("alertdialog");
  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.optionLists.deleteOption.replacementLabel }));
  fireEvent.click(await screen.findByRole("option", { name: into }));
  fireEvent.click(within(dialog).getByRole("button", { name: copy.common.delete }));
}

test("a Stage being deleted keeps its column and cards on the board until the save answers", async () => {
  setup(undefined, undefined, undefined, undefined, { [applied.id]: 1 });
  const served = globalThis.fetch;
  let answer: (() => void) | undefined;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") await new Promise<void>((resolve) => (answer = resolve));
    if (answer && url.startsWith("/api/entities/applications") && (init?.method ?? "GET") === "GET") return Response.json({ message: "The server is busy." }, { status: 503 });
    return served(url, init);
  });
  await openBoard();

  await deleteInto("Applied", "Saved");
  await waitFor(() => expect(answer).toBeDefined());
  expect(columnNames()).toEqual(stagesInOrder);
  expect(cardsIn("Applied")).toEqual(["AcmeBackend Engineer"]);

  act(() => answer?.());
  await waitFor(() => expect(cardsIn("Saved")).toEqual(["AcmeBackend Engineer"]));
  expect(columnNames()).toEqual(["Wishlist", "Saved", "Accepted", "Rejected"]);
});

test("a hidden replacement column shows again as a deleted Stage's cards move into it, and focus goes to its menu", async () => {
  setup(undefined, undefined, undefined, undefined, { [applied.id]: 1 });
  const served = globalThis.fetch;
  let deleted = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PUT") deleted = true;
    if (deleted && url.startsWith("/api/entities/applications") && (init?.method ?? "GET") === "GET") return Response.json({ message: "The server is busy." }, { status: 503 });
    return served(url, init);
  });
  await openBoard(`&hide=${json([saved.id])}`);

  await deleteInto("Applied", "Saved");

  await waitFor(() => expect(cardsIn("Saved")).toEqual(["AcmeBackend Engineer"]));
  expect(document.querySelector("[data-slot=hidden-count]")).toBeNull();
  await waitFor(() => expect(document.activeElement).toBe(columnMenuButton("Saved")));
});

test("a Delete that fails leaves focus alone when the column is hidden later", async () => {
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (url.endsWith("/usages") ? Response.json({ message: "The server is busy." }, { status: 503 }) : served(url, init)));
  const error = vi.spyOn(toast, "error");
  await openBoard();

  await chooseInColumn("Saved", copy.common.delete);
  await waitFor(() => expect(error).toHaveBeenCalled());
  fireEvent.click(screen.getByRole("button", { name: copy.lists.display.title }));
  const panel = await screen.findByRole("menu", { name: copy.lists.display.title });
  fireEvent.click(within(panel).getByRole("menuitem", { name: new RegExp(`^${copy.lists.columns.title}, `) }));
  const box = await screen.findByRole("menuitemcheckbox", { name: "Saved" });
  box.focus();
  fireEvent.click(box);

  await waitFor(() => expect(columnNames()).not.toContain("Saved"));
  expect(document.activeElement).toBe(box);
});

test("a Category chosen from the column menu says so in a toast with Undo, since the board does not show it", async () => {
  await openBoard();

  fireEvent.click(within(await openColumnMenu("Saved")).getByRole("menuitemradio", { name: copy.optionLists.fixed.stageCategories.won }));

  expect(await screen.findByText(changeToast({ kind: "changed", thing: copy.terms.stage }) as string)).toBeDefined();
  expect(screen.getByRole("button", { name: copy.app.undo.button })).toBeDefined();
});

test.each([
  ["a Move Right", (name: string) => chooseInColumn(name, copy.lists.board.moveRight), copy.lists.kanban.moveError],
  [
    "a Category",
    async (name: string) => fireEvent.click(within(await openColumnMenu(name)).getByRole("menuitemradio", { name: copy.optionLists.fixed.stageCategories.won })),
    copy.lists.board.choiceError,
  ],
])("%s that fails to save says what failed, then why", async (_name, act, failed) => {
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (init?.method === "PUT" ? Response.json({ message: copy.server.busyError }, { status: 503 }) : served(url, init)));
  await openBoard();

  await act("Applied");

  expect(await screen.findByText(`${failed("Applied")} ${copy.server.busyError}`)).toBeTruthy();
});

test("a Delete that fails to save says what failed, then why", async () => {
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => (init?.method === "PUT" ? Response.json({ message: copy.server.busyError }, { status: 503 }) : served(url, init)));
  await openBoard();

  await chooseInColumn("Saved", copy.common.delete);

  expect(await screen.findByText(`${copy.lists.board.deleteError("Saved")} ${copy.server.busyError}`)).toBeTruthy();
});
