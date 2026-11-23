import {
  applicationType,
  builtInViews,
  copy,
  type EntityRecord,
  emptyEntityValues,
  interactionType,
  type Option,
  optionLists,
  organizationType,
} from "@nextrole/shared";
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
const day = 86_400_000;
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

function open(search = "") {
  window.history.replaceState(null, "", `/pipeline${search}`);
  render(<App />);
}

test("the heading shows at once, the board has the Stages in order with no view tabs or switch, and a card opens its record", async () => {
  open();

  expect(await screen.findByRole("heading", { level: 1, name: copy.app.nav.pipeline })).toBeDefined();
  await screen.findByRole("link", { name: /^Acme/ });
  const names = within(board())
    .getAllByRole("list")
    .map((list) => document.getElementById(list.getAttribute("aria-labelledby")?.split(" ")[0] ?? "")?.textContent);
  expect(names).toEqual(stagesInOrder);
  expect(screen.queryByRole("tablist")).toBeNull();
  expect(screen.queryByRole("radio", { name: copy.lists.viewType.table })).toBeNull();
  expect(screen.queryByRole("radio", { name: copy.lists.viewType.kanban })).toBeNull();

  fireEvent.click(screen.getByRole("link", { name: /^Acme/ }));
  expect(await screen.findByRole("heading", { level: 1, name: "Acme" })).toBeDefined();
});

test("a changed filter saves into the Pipeline view", async () => {
  const filters = encodeURIComponent(JSON.stringify([{ field: "stage", type: "options", ids: [saved.id] }]));
  open(`?filters=${filters}`);

  fireEvent.click(await screen.findByRole("button", { name: copy.lists.views.saveChanges }));

  await waitFor(() =>
    expect(views.fetch.mock.calls.some(([url, init]) => url === `/api/views/${pipelineView.id}` && init?.method === "PATCH")).toBe(true),
  );
});

test("a card shows the days since its Application's last Interaction, counting no planned one, and nothing when there is none", async () => {
  serve({ organizations: [acme, globex], applications: [backend, frontend], interactions: [touch(30, -3 * day), touch(31, -day), touch(32, 2 * day)] });
  open();

  const since = copy.records.interactions.sinceLastContact("");
  const acmeCard = await screen.findByRole("link", { name: /^Acme/ });
  expect(acmeCard.textContent).toContain(copy.records.interactions.sinceLastContact(new Intl.NumberFormat(undefined, { style: "unit", unit: "day", unitDisplay: "long" }).format(1)));
  expect((await screen.findByRole("link", { name: /^Globex/ })).textContent).not.toContain(since.trim());
});

test("the search row ends with New, then the page menu, which opens Fields & Lists at Stages", async () => {
  open();

  await screen.findByRole("link", { name: /^Acme/ });
  const row = screen.getByRole("textbox", { name: copy.lists.search.label }).closest("[data-action-row]") as HTMLElement;
  const controls = [...row.querySelectorAll("button, a")].map((each) => each.getAttribute("aria-label") ?? each.textContent);
  expect(controls.slice(-2)).toEqual([copy.records.page.new(copy.terms.application), copy.common.moreActions]);

  fireEvent.pointerDown(within(row).getByRole("button", { name: copy.common.moreActions }), { button: 0, ctrlKey: false });
  const item = within(await screen.findByRole("menu")).getByRole("menuitem", { name: copy.lists.board.editList(copy.optionLists.stages.title) });
  expect(item.getAttribute("href")).toBe("/fields/stages");
});
