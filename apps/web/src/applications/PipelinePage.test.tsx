import { applicationType, builtInViews, copy, type EntityRecord, emptyEntityValues, type Option, optionLists, organizationType } from "@nextrole/shared";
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

const pipeline = builtInViews.find((view) => view.key === "pipeline");
if (!pipeline) throw new Error("No Pipeline view.");
const pipelineView = testView(9, { name: pipeline.name, entityType: "applications", key: pipeline.key, state: pipeline.state });

let views: ReturnType<typeof fakeViewsApi>;
let restoreHeight: () => void = () => {};

beforeEach(() => {
  const lists = fakeOptionListsApi(optionLists, { palette: structuredClone(testPalette), stages: structuredClone(stages) });
  views = fakeViewsApi([structuredClone(pipelineView)], lists.fetch);
  const api = fakeEntitiesApi({
    records: { organizations: [structuredClone(acme)], applications: [structuredClone(backend)] },
    fallback: views.fetch,
    lists: lists.lists,
  });
  vi.stubGlobal("fetch", fakeCustomFieldsApi([], api.fetch).fetch);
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

test("the heading shows at once, and the board has the Stages in order with no view tabs or switch", async () => {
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
});

test("a changed filter saves into the Pipeline view", async () => {
  const filters = encodeURIComponent(JSON.stringify([{ field: "stage", type: "options", ids: [saved.id] }]));
  open(`?filters=${filters}`);

  fireEvent.click(await screen.findByRole("button", { name: copy.lists.views.saveChanges }));

  await waitFor(() =>
    expect(views.fetch.mock.calls.some(([url, init]) => url === `/api/views/${pipelineView.id}` && init?.method === "PATCH")).toBe(true),
  );
});

test("a card opens its record", async () => {
  open();

  fireEvent.click(await screen.findByRole("link", { name: /^Acme/ }));

  expect(await screen.findByRole("heading", { level: 1, name: "Acme" })).toBeDefined();
});
