import { applicationType, builtInViews, copy, dayMs, emptyEntityValues, type EntityRecord, interactionType, type Option, optionLists, organizationType } from "@nextrole/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { App } from "../App";
import { stubColumnHeight } from "../components/kanban-fixtures";
import { fakeCustomFieldsApi } from "../custom-fields/fake-api";
import { fakeEntitiesApi, testRecord } from "../entities/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi, testView } from "../views/fake-api";

const stage = (n: number, name: string, position: number, color: Option): Option => ({ id: testId(n), name, position, color: color.id, extras: { category: "open" } });
const [gray, red] = testPalette as [Option, Option];
const stages = [stage(22, "Saved", 1, gray), stage(20, "Applied", 0, red), stage(23, "Rejected", 2, gray)];
const [saved, applied] = stages as [Option, Option];
const stagesInOrder = ["Applied", "Saved", "Rejected"];

const acme = testRecord(1, { ...emptyEntityValues(organizationType), name: "Acme" });
const backend: EntityRecord = testRecord(3, { ...emptyEntityValues(applicationType), organization: acme.id, stage: applied.id });
const globex = testRecord(2, { ...emptyEntityValues(organizationType), name: "Globex" });
const frontend: EntityRecord = testRecord(4, { ...emptyEntityValues(applicationType), organization: globex.id, stage: applied.id });
const touch = (n: number, offset: number) =>
  testRecord(n, { ...emptyEntityValues(interactionType), kind: "call", direction: "outgoing", occurredAt: new Date(Date.now() + offset).toISOString(), applications: [backend.id] });

const pipeline = builtInViews.find((view) => view.key === "pipeline");
if (!pipeline) throw new Error("No Pipeline view.");
const pipelineView = testView(9, { name: pipeline.name, entityType: "applications", key: pipeline.key, state: pipeline.state });

let views: ReturnType<typeof fakeViewsApi>;
let restoreHeight: () => void = () => {};

function serve(records: Record<string, EntityRecord[]>) {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), stages: structuredClone(stages) });
  views = fakeViewsApi([structuredClone(pipelineView)], lists.fetch);
  const api = fakeEntitiesApi({ records: structuredClone(records), fallback: views.fetch, lists: lists.lists });
  vi.stubGlobal("fetch", fakeCustomFieldsApi([], api.fetch).fetch);
}

beforeEach(() => {
  serve({ organizations: [acme], applications: [backend] });
  restoreHeight = stubColumnHeight();
});

afterEach(() => {
  restoreHeight();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.replaceState(null, "", "/");
  localStorage.clear();
});

const board = () => document.querySelector<HTMLElement>("[data-slot=kanban]") as HTMLElement;

const columnNames = () =>
  within(board())
    .getAllByRole("list")
    .map((list) => document.getElementById(list.getAttribute("aria-labelledby")?.split(" ")[0] ?? "")?.textContent);

function open(search = "") {
  window.history.replaceState(null, "", `/pipeline${search}`);
  render(<App />);
}

test("the heading shows at once, the board has the Stages in order with no view tabs or switch, and a card opens its record", async () => {
  open();

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.pipeline })).toBeDefined();
  await screen.findByRole("link", { name: /^Acme/ });
  expect(columnNames()).toEqual(stagesInOrder);
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("radio", { name: copy.lists.viewType.table })).toBeNull();
  expect(screen.queryByRole("radio", { name: copy.lists.viewType.kanban })).toBeNull();

  fireEvent.click(screen.getByRole("link", { name: /^Acme/ }));
  expect(await screen.findByRole("heading", { level: 1, name: "Acme" })).toBeDefined();
});

test("a filter named in the address shows on the Pipeline but is not kept in its view, and Reset takes it off", async () => {
  const filters = encodeURIComponent(JSON.stringify([{ field: "stage", type: "options", ids: [saved.id] }]));
  open(`?filters=${filters}`);

  fireEvent.click(await screen.findByRole("button", { name: copy.lists.views.resetChanges }));
  await waitFor(() => expect(screen.queryByRole("button", { name: copy.lists.views.resetChanges })).toBeNull());
  expect(views.fetch.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(false);
});

test("a card shows the days since its Application's last Interaction, counting no planned one, and nothing when there is none", async () => {
  serve({ organizations: [acme, globex], applications: [backend, frontend], interactions: [touch(30, -3 * dayMs), touch(31, -dayMs), touch(32, 2 * dayMs)] });
  open();

  const since = copy.records.interactions.sinceLastContact("");
  const acmeCard = await screen.findByRole("link", { name: /^Acme/ });
  expect(acmeCard.textContent).toContain(copy.records.interactions.sinceLastContact(new Intl.NumberFormat(undefined, { style: "unit", unit: "day", unitDisplay: "long" }).format(1)));
  expect((await screen.findByRole("link", { name: /^Globex/ })).textContent).not.toContain(since.trim());
});

test("the right side holds New, then the page menu with Add Stage and Edit Stages", async () => {
  open();

  await screen.findByRole("link", { name: /^Acme/ });
  const row = document.querySelector("[data-slot=page-actions]") as HTMLElement;
  const controls = [...row.querySelectorAll("button, a")].map((each) => each.getAttribute("aria-label") ?? each.textContent);
  expect(controls).toEqual([copy.records.page.new(copy.terms.application), copy.common.moreActions]);

  fireEvent.click(within(row).getByRole("button", { name: copy.common.moreActions }));
  const menu = await screen.findByRole("menu");
  expect(
    within(menu)
      .getAllByRole("menuitem")
      .map((item) => item.textContent),
  ).toEqual([copy.optionLists.options.addLabel(copy.terms.stage), copy.lists.board.editList(copy.optionLists.stages.title)]);
  expect(
    within(menu)
      .getByRole("menuitem", { name: copy.lists.board.editList(copy.optionLists.stages.title) })
      .getAttribute("href"),
  ).toBe("/fields/stages");
});

test("Add Stage in the page menu validates the name, lets you set color and category, adds the stage and closes", async () => {
  open();

  await screen.findByRole("link", { name: /^Acme/ });
  const row = document.querySelector("[data-slot=page-actions]") as HTMLElement;
  fireEvent.click(within(row).getByRole("button", { name: copy.common.moreActions }));
  fireEvent.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: copy.optionLists.options.addLabel(copy.terms.stage) }));

  const dialog = await screen.findByRole("dialog", { name: copy.optionLists.options.addLabel(copy.terms.stage) });
  const input = within(dialog).getByRole("textbox", { name: copy.optionLists.name });
  const submit = within(dialog).getByRole("button", { name: copy.optionLists.addOption.addButton });

  fireEvent.click(submit);
  expect(within(dialog).getByText(copy.optionLists.errors.nameRequired(copy.terms.stage))).toBeDefined();

  fireEvent.change(input, { target: { value: "applied" } });
  fireEvent.click(submit);
  expect(within(dialog).getByText(copy.optionLists.errors.nameTaken(copy.terms.stage, "applied"))).toBeDefined();

  fireEvent.click(within(dialog).getByRole("combobox", { name: copy.terms.color.title.one }));
  const swatches = await screen.findByRole("radiogroup", { name: copy.optionLists.colors.pickerLabel });
  fireEvent.click(within(swatches).getByRole("radio", { name: red.name }));

  const category = within(dialog).getByRole("radiogroup", { name: copy.optionLists.stages.categoryLabel });
  fireEvent.click(within(category).getByRole("radio", { name: copy.optionLists.fixed.stageCategories.won }));

  const scrolled = vi.spyOn(Element.prototype, "scrollIntoView").mockImplementation(() => {});
  fireEvent.change(input, { target: { value: "Offer" } });
  fireEvent.click(submit);

  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  await waitFor(() => expect(columnNames()).toEqual([...stagesInOrder, "Offer"]));
  expect(scrolled).toHaveBeenCalled();

  fireEvent.click(screen.getByRole("button", { name: copy.lists.board.columnActions("Offer") }));
  const offerMenu = await screen.findByRole("menu");
  const offerCategory = within(offerMenu).getByRole("group", { name: copy.optionLists.stages.categoryLabel });
  expect(within(offerCategory).getByRole("menuitemradio", { checked: true }).textContent).toBe(copy.optionLists.fixed.stageCategories.won);
});
