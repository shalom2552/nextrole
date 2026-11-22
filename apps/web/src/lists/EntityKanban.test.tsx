import {
  applicationType,
  boardFields,
  builtInViews,
  copy,
  defaultListState,
  type EntityRecord,
  emptyEntityValues,
  listFieldsOf,
  type Option,
  openingSort,
  optionLists,
  organizationType,
  resolveEntityType,
  type SavedView,
} from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { toast } from "sonner";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { createQueryClient } from "../api/query-client";
import { dragByKeys, stubColumnHeight } from "../components/kanban-fixtures";
import { fakeCustomFieldsApi, testCustomField } from "../custom-fields/fake-api";
import { fakeEntitiesApi, testRecord } from "../entities/fake-api";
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
const application = (n: number, of: EntityRecord, values: EntityRecord["values"]) =>
  testRecord(n, { ...emptyEntityValues(applicationType), organization: of.id, ...values });
const backend = application(3, acme, { role: backendRole.id, stage: applied.id });
const data = application(4, bootcamp, { role: dataRole.id, stage: wishlist.id });

const acmeName = "Acme · Backend Engineer";
const pipeline = builtInViews.find((view) => view.key === "pipeline");
if (!pipeline) throw new Error("No Pipeline view.");
const pipelineView = testView(9, { name: pipeline.name, entityType: "applications", key: pipeline.key, state: pipeline.state });

let api: ReturnType<typeof fakeEntitiesApi>;
let restoreHeight: () => void = () => {};

function setup(applications: EntityRecord[] = [backend, data], definitions: Parameters<typeof fakeCustomFieldsApi>[0] = [], views: SavedView[] = [pipelineView]) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), stages: structuredClone(stages), roles: structuredClone(roles) });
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

async function openBoard(search = "") {
  window.history.replaceState(null, "", `/applications?type=kanban${search}`);
  render(<App />);
  await screen.findAllByRole("link", { name: /^Acme|^Bootcamp/ }, { timeout: 3000 });
}

const board = () => document.querySelector<HTMLElement>("[data-slot=kanban]") as HTMLElement;

const columnNames = () => within(board()).getAllByRole("list").map((list) => document.getElementById(list.getAttribute("aria-labelledby")?.split(" ")[0] ?? "")?.textContent);

const column = (name: string) =>
  within(board())
    .getAllByRole("list")
    .find((list) => document.getElementById(list.getAttribute("aria-labelledby")?.split(" ")[0] ?? "")?.textContent === name) as HTMLElement;

const cardsIn = (name: string) => within(column(name)).queryAllByRole("link").map((link) => link.textContent);

const patches = () => api.writes.filter((write) => write.method === "PATCH");

test("columns are the Stages in their order, each with its own color's dot, empty ones kept, and no column for no Stage", async () => {
  await openBoard();

  expect(columnNames()).toEqual(stagesInOrder);
  const dots = [...board().querySelectorAll("[data-slot=kanban-column]")].map((one) => (one.querySelector("[data-slot=color-dot]") as HTMLElement | null)?.style.cssText);
  expect(dots.every((dot) => dot?.includes("--option-color"))).toBe(true);
  expect(dots[0]).toContain(red.color);
  expect(dots[1]).toContain(blue.color);
  expect(cardsIn("Applied")).toEqual(["AcmeBackend Engineer"]);
  expect(cardsIn("Saved")).toEqual([]);
});

test("a board by a list with no colors draws no dots and keeps a column for no value", async () => {
  await openBoard("&group=role");

  expect(columnNames()).toEqual(["Backend Engineer", "Data Engineer", copy.lists.state.noValue(copy.terms.role.title.one)]);
  expect(board().querySelector("[data-slot=color-dot]")).toBeNull();
});

test("a card shows its record's name and second line, not the value it is grouped by", async () => {
  await openBoard();

  const card = within(column("Applied")).getByRole("link");
  expect(within(card).getByText("Acme")).toBeDefined();
  expect(within(card).getByText("Backend Engineer")).toBeDefined();
  expect(within(card).queryByText("Applied")).toBeNull();
});

test("a card with no second line keeps its place for one, so every card is one height", async () => {
  setup([backend, application(5, bootcamp, { stage: applied.id })]);
  await openBoard();

  const bare = within(column("Applied")).getByRole("link", { name: /^Bootcamp/ });
  expect(bare.children).toHaveLength(2);
  expect(bare.children[1]?.getAttribute("data-none")).toBe(copy.records.page.noRole);
});

test("a click on a card opens its record", async () => {
  await openBoard();

  fireEvent.click(within(column("Applied")).getByRole("link"));

  expect(await screen.findByRole("heading", { level: 1, name: "Acme" })).toBeDefined();
});

test("a keyboard move sends one write of the new Stage, and the card stays in its new column", async () => {
  await openBoard();

  await dragByKeys(within(column("Applied")).getByRole("link"), ["Space", "ArrowRight", "Space"]);

  await waitFor(() => expect(patches()).toEqual([{ method: "PATCH", url: `/api/entities/applications/${backend.id}`, body: { stage: wishlist.id } }]));
  await waitFor(() => expect(cardsIn("Wishlist")).toContain("AcmeBackend Engineer"));
  expect(cardsIn("Applied")).toEqual([]);
});

test("a moved card shows in its new column before the answer comes", async () => {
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
  await waitFor(() => expect(patches()).toHaveLength(1));
  expect(cardsIn("Wishlist")).toContain("AcmeBackend Engineer");
});

test("a move that fails puts the card back and says what failed", async () => {
  const error = vi.spyOn(toast, "error");
  const served = globalThis.fetch;
  const refusal = copy.server.records.noRecordError(copy.terms.application);
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) =>
    init?.method === "PATCH" ? Response.json({ message: refusal }, { status: 409 }) : served(url, init),
  );
  await openBoard();

  await dragByKeys(within(column("Applied")).getByRole("link"), ["Space", "ArrowRight", "Space"]);

  await waitFor(() => expect(error).toHaveBeenCalledWith(`${copy.lists.kanban.moveError(acmeName)} ${refusal}`));
  await waitFor(() => expect(cardsIn("Applied")).toEqual(["AcmeBackend Engineer"]));
  expect(cardsIn("Wishlist")).toEqual(["BootcampData Engineer"]);
});

test("a card dropped back on its own column sends nothing", async () => {
  await openBoard();

  await dragByKeys(within(column("Applied")).getByRole("link"), ["Space", "Space"]);

  expect(patches()).toEqual([]);
  expect(cardsIn("Applied")).toEqual(["AcmeBackend Engineer"]);
});

test("search and filters hide cards and keep every column", async () => {
  await openBoard(`&q=Bootcamp`);
  expect(columnNames()).toEqual(stagesInOrder);
  expect(cardsIn("Applied")).toEqual([]);
  expect(cardsIn("Wishlist")).toEqual(["BootcampData Engineer"]);
});

test("a filter on another field hides the cards it leaves out", async () => {
  await openBoard(`&filters=${json([{ field: "role", type: "options", ids: [dataRole.id] }])}`);

  expect(columnNames()).toEqual(stagesInOrder);
  expect(cardsIn("Applied")).toEqual([]);
});

test("a filter on the grouped field hides the columns it leaves out", async () => {
  await openBoard(`&filters=${json([{ field: "stage", type: "options", ids: [saved.id, applied.id] }])}`);

  expect(columnNames()).toEqual(["Applied", "Saved"]);
});

test("when search hides every card the board gives way to the no-matches message with Clear", async () => {
  window.history.replaceState(null, "", "/applications?type=kanban&q=nothing-like-this");
  render(<App />);

  expect(await screen.findByRole("button", { name: copy.lists.empty.clear("search") })).toBeDefined();
  expect(board()).toBeNull();
});

test("with no records at all the board gives way to the empty state, whose New is the only one", async () => {
  setup([]);
  window.history.replaceState(null, "", "/applications?type=kanban");
  render(<App />);

  expect(await screen.findByText(copy.lists.empty.none(copy.terms.application.title.many))).toBeDefined();
  expect(board()).toBeNull();
  expect(screen.getAllByRole("link", { name: copy.records.page.new(copy.terms.application) })).toHaveLength(1);
});

const radio = (name: string) => screen.getByRole("radio", { name });
const tableLoaded = () => screen.findByRole("checkbox", { name: copy.common.components.selectRow(acmeName) });

async function openTable() {
  window.history.replaceState(null, "", "/applications");
  render(<App />);
  await tableLoaded();
}

test("switching between Table and Kanban, by keyboard or click, leaves focus on the switch", async () => {
  await openTable();

  const table = radio(copy.lists.viewType.table);
  act(() => table.focus());
  fireEvent.keyDown(table, { key: "ArrowRight" });
  await waitFor(() => expect(board()).not.toBeNull());
  expect(document.activeElement).toBe(radio(copy.lists.viewType.kanban));

  act(() => table.focus());
  fireEvent.click(table);
  await tableLoaded();
  expect(document.activeElement).toBe(table);
});

test("Table, then Kanban, then Table writes no group and leaves the view unchanged", async () => {
  await openTable();

  fireEvent.click(radio(copy.lists.viewType.kanban));
  await waitFor(() => expect(board()).not.toBeNull());
  expect(columnNames()).toEqual(stagesInOrder);
  expect(new URLSearchParams(window.location.search).has("group")).toBe(false);

  fireEvent.click(radio(copy.lists.viewType.table));
  await tableLoaded();
  expect(window.location.search).toBe("");
  expect(screen.queryByRole("button", { name: copy.lists.views.resetChanges })).toBeNull();
});

test("in kanban, Display shows the column field and lists the board fields and the sort fields", async () => {
  await openBoard();

  fireEvent.click(screen.getByRole("button", { name: copy.lists.display.title }));
  const panel = await screen.findByRole("dialog", { name: copy.lists.display.title });
  fireEvent.click(within(panel).getByRole("button", { name: copy.lists.display.groupedBy(copy.terms.stage.title.one) }));

  const fields = listFieldsOf(resolveEntityType(applicationType, []));
  const groups = within(panel).getAllByRole("option");
  expect(groups.map((option) => option.textContent)).toEqual(boardFields(fields).map((field) => field.label));
  expect(groups.find((option) => option.getAttribute("aria-checked") === "true")?.textContent).toBe(copy.terms.stage.title.one);

  fireEvent.click(within(panel).getByRole("button", { name: copy.common.back }));
  const opening = fields.find((field) => field.key === openingSort(fields)?.field)?.label ?? "";
  fireEvent.click(within(panel).getByRole("button", { name: copy.lists.display.sortedBy(opening) }));
  const sorts = within(panel).getAllByRole("option");
  expect(sorts.map((option) => option.textContent)).toEqual(fields.filter((field) => field.sortKey !== null).map((field) => field.label));
});

test("a saved board with no stored group opens on the type's default field, unchanged", async () => {
  const savedBoard = testView(10, { name: "Board", entityType: "applications", state: { ...defaultListState(applicationType), viewType: "kanban" } });
  setup(undefined, [], [pipelineView, savedBoard]);
  window.history.replaceState(null, "", `/applications?view=${savedBoard.id}`);
  render(<App />);

  await waitFor(() => expect(board()).not.toBeNull());
  expect(columnNames()).toEqual(stagesInOrder);
  expect(screen.queryByRole("button", { name: copy.lists.views.resetChanges })).toBeNull();
});

test("a board has no selection boxes and no bulk bar", async () => {
  await openBoard();

  expect(screen.queryAllByRole("checkbox")).toEqual([]);
  expect(screen.queryByRole("toolbar")).toBeNull();
});

test("switching to the board and back clears what was selected in the table", async () => {
  window.history.replaceState(null, "", "/applications");
  render(<App />);
  fireEvent.click(await screen.findByRole("checkbox", { name: copy.common.components.selectRow(acmeName) }));
  expect(screen.getByRole("toolbar", { name: copy.lists.bulk.selected(1) })).toBeDefined();

  fireEvent.click(screen.getByRole("radio", { name: copy.lists.viewType.kanban }));
  await waitFor(() => expect(board()).not.toBeNull());
  fireEvent.click(screen.getByRole("radio", { name: copy.lists.viewType.table }));

  const box = await screen.findByRole("checkbox", { name: copy.common.components.selectRow(acmeName) });
  expect(box.getAttribute("aria-checked")).toBe("false");
  expect(screen.queryByRole("toolbar")).toBeNull();
});

function openFixed(path = "/board") {
  const router = createAppRouter({ entityPages: [{ path: "/board", page: () => <EntityList type={applicationType} viewKey="pipeline" /> }] });
  window.history.replaceState(null, "", path);
  render(
    <QueryClientProvider client={createQueryClient()}>
      <UndoProvider>
        <RouterProvider router={router} />
      </UndoProvider>
    </QueryClientProvider>,
  );
}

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
  openFixed();

  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith("/api/entities/applications", expect.anything()));
  expect(board()).toBeNull();
  await act(async () => answer());

  await waitFor(() => expect(board()).not.toBeNull());
  expect(columnNames()).toEqual(stagesInOrder);
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("radiogroup", { name: copy.lists.viewType.label })).toBeNull();
});

test("on a fixed view a search shows no Reset and Save", async () => {
  openFixed("/board?q=Acme");

  expect(await screen.findByRole("textbox", { name: copy.lists.search.label })).toHaveProperty("value", "Acme");
  await screen.findAllByRole("link", { name: /^Acme/ }, { timeout: 3000 });
  expect(screen.queryByRole("link", { name: /^Bootcamp/ })).toBeNull();
  expect(screen.queryByRole("button", { name: copy.lists.views.resetChanges })).toBeNull();
});

test("on a fixed view, Reset hands focus to the search box", async () => {
  openFixed(`/board?sort=${encodeURIComponent(JSON.stringify({ field: "role", direction: "asc" }))}`);

  const reset = await screen.findByRole("button", { name: copy.lists.views.resetChanges });
  act(() => reset.focus());
  fireEvent.click(reset);

  await waitFor(() => expect(screen.queryByRole("button", { name: copy.lists.views.resetChanges })).toBeNull());
  expect(document.activeElement).toBe(screen.getByRole("textbox", { name: copy.lists.search.label }));
});

const newIn = (column: string) => copy.lists.kanban.newIn(copy.terms.application, column);
const newHeading = () => screen.findByRole("heading", { level: 1, name: copy.records.page.new(copy.terms.application) });

test("every Stage column has a New button named for it, none for no Stage, though cards sit there", async () => {
  setup([backend, application(6, bootcamp, { stage: null })]);
  await openBoard();

  expect(stagesInOrder.map((name) => screen.getAllByRole("link", { name: newIn(name) }).length)).toEqual(stagesInOrder.map(() => 1));
  const none = copy.lists.state.noValue(copy.terms.stage.title.one);
  expect(columnNames()).toContain(none);
  expect(screen.queryByRole("link", { name: newIn(none) })).toBeNull();
});

test("New in a Stage column opens New Application on that Stage, and Save creates it there", async () => {
  await openBoard();

  fireEvent.click(screen.getByRole("link", { name: newIn("Saved") }));

  await newHeading();
  await waitFor(() => expect(screen.getByRole("combobox", { name: copy.terms.stage.title.one }).textContent).toBe("Saved"));
  fireEvent.click(screen.getByRole("button", { name: copy.terms.organization.title.one }));
  fireEvent.click(await screen.findByRole("option", { name: /^Bootcamp/ }));
  fireEvent.click(screen.getByRole("button", { name: copy.common.save }));
  await screen.findByRole("heading", { level: 1, name: "Bootcamp" });
  expect(api.writes.at(-1)?.body).toMatchObject({ organization: bootcamp.id, stage: saved.id });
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

test("a board by an optional field offers New on its no-value column too, which leaves the field empty", async () => {
  await openBoard("&group=role");

  const none = copy.lists.state.noValue(copy.terms.role.title.one);
  expect(screen.getByRole("link", { name: newIn("Data Engineer") })).toBeDefined();
  fireEvent.click(screen.getByRole("link", { name: newIn(none) }));

  await newHeading();
  expect(screen.getByRole("combobox", { name: copy.terms.role.title.one }).textContent).not.toContain("Data Engineer");
  expect(screen.getByRole("combobox", { name: copy.terms.role.title.one }).textContent).not.toContain("Backend Engineer");
});

test("on a board by a checkbox, New in the checked column opens New Application with it checked, and in the other unchecked", async () => {
  const remote = testCustomField(70, { entityType: "applications", label: "Remote", kind: "checkbox" });
  setup([backend, data], [remote]);
  await openBoard(`&group=${remote.id}`);

  fireEvent.click(screen.getByRole("link", { name: newIn(copy.lists.filter.checked) }));
  await newHeading();
  await waitFor(() => expect(screen.getByRole("checkbox", { name: remote.label }).getAttribute("aria-checked")).toBe("true"));

  act(() => window.history.back());
  await waitFor(() => expect(board()).not.toBeNull());
  fireEvent.click(screen.getByRole("link", { name: newIn(copy.lists.filter.notChecked) }));
  await newHeading();
  expect(screen.getByRole("checkbox", { name: remote.label }).getAttribute("aria-checked")).toBe("false");
});
