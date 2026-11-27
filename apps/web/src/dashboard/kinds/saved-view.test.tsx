import {
  contactType,
  copy,
  defaultListState,
  emptyEntityValues,
  type EntityRecord,
  entityTypes,
  type ListState,
  type SavedView,
  type StoredDashboard,
  type ViewCut,
  type Widget,
} from "@nextrole/shared";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import { App } from "../../App";
import { dragByKeys } from "../../components/kanban-fixtures";
import { pipelinePath } from "../../applications/PipelinePage";
import { fakeEntitiesApi, testRecord } from "../../entities/fake-api";
import { listPath, recordPath } from "../../entities/paths";
import { answerEmpty } from "../../notifications/fake-api";
import { testId } from "../../option-lists/fake-api";
import { testView } from "../../views/fake-api";
import { widgetKinds } from "../kinds";
import savedView from "./saved-view";

const words = copy.dashboard.kinds.savedView;
const kinds = copy.dashboard;

const contact = (n: number, name: string): EntityRecord => testRecord(n, { ...emptyEntityValues(contactType), name });
const ada = contact(1, "Ada Park");
const ben = contact(2, "Ben Ito");
const cleo = contact(3, "Cleo Ruiz");

const grouped: ListState = { ...defaultListState(contactType), group: "kind" };
const byKind = testView(1, { name: "By Kind", state: grouped });
const recruiters = testView(2, { name: "Recruiters" });
const pipeline: SavedView = { ...testView(3, { name: "Pipeline", entityType: "applications" }), key: "pipeline" };

function cutOf(view: SavedView, part: Partial<ViewCut> = {}): ViewCut {
  return { view, state: view.state, groups: [{ key: null, label: null, rows: [ada, ben], count: 2 }], matched: 2, total: 2, next: null, ...part };
}

const groupedCut = cutOf(byKind, {
  groups: [
    { key: testId(40), label: "Recruiter", rows: [ada, ben], count: 4 },
    { key: testId(41), label: "Friend", rows: [cleo], count: 3 },
  ],
  matched: 7,
  total: 9,
});

const placed = (n: number, options: Record<string, unknown>): Widget => ({ id: testId(n), kind: savedView.slug, span: 2, options });

interface Served {
  cuts?: Record<string, ViewCut>;
  views?: SavedView[];
  records?: EntityRecord[];
  later?: "hang";
}

let asked: string[] = [];

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  asked = [];
});

async function openDashboard(widgets: Widget[], { cuts = {}, views = [], records = [], later }: Served = {}) {
  const dashboard: StoredDashboard = { preset: "threeEven", widgets };
  const api = fakeEntitiesApi({
    records: { contacts: structuredClone(records) },
    dashboard,
    fallback: async (url) => {
      const cut = url.match(/^\/api\/views\/([^/]+)\/cut\?(.+)$/);
      if (cut) {
        asked.push(url);
        if (later === "hang" && asked.length > 1) return new Promise<Response>(() => {});
        const found = cuts[cut[1] as string];
        return found ? Response.json(found) : Response.json({ message: copy.lists.views.gone }, { status: 404 });
      }
      const typed = url.match(/^\/api\/views\?entityType=(.+)$/);
      if (typed) return Response.json(views.filter((view) => view.entityType === typed[1]));
      return answerEmpty(url);
    },
  });
  vi.stubGlobal("fetch", api.fetch);
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard });
  return api;
}

const region = (name: string) => screen.findByRole("region", { name });

test("Saved View is a known kind from its file alone, placed as often as you like, two columns wide", () => {
  expect(widgetKinds).toContain(savedView);
  expect(savedView.several).toBe(true);
  expect(savedView.span).toBe(2);
});

test("it draws the view's rows as the list does: each a link to its record, band heads with their full counts, and how many of how many", async () => {
  await openDashboard([placed(1, { view: byKind.id, show: 5 })], { cuts: { [byKind.id]: groupedCut } });

  const widget = await region(byKind.name);
  const link = await within(widget).findByRole("link", { name: ada.values.name as string });
  expect(link.getAttribute("href")).toBe(recordPath(contactType, ada.id));
  expect(within(widget).getByRole("link", { name: cleo.values.name as string })).toBeDefined();
  const bands = [...widget.querySelectorAll("th[scope=rowgroup]")].map((band) => band.textContent);
  expect(bands).toEqual(["Recruiter4", "Friend3"]);
  expect(within(widget).getByText(kinds.more(3, 7))).toBeDefined();
  expect(asked[0]).toContain(`/api/views/${byKind.id}/cut?show=5&`);
});

test("a view shown whole has no count line", async () => {
  await openDashboard([placed(1, { view: recruiters.id, show: 5 })], { cuts: { [recruiters.id]: cutOf(recruiters) } });

  const widget = await region(recruiters.name);
  await within(widget).findByRole("link", { name: ada.values.name as string });
  expect(within(widget).queryByText(kinds.more(2, 2))).toBeNull();
});

test("the header and every control are named by the view, and two Widgets of one view get a number", async () => {
  await openDashboard([placed(1, { view: recruiters.id }), placed(2, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) } });

  expect(await region(recruiters.name)).toBeDefined();
  expect(await region(kinds.nth(recruiters.name, 2))).toBeDefined();
  expect(screen.getByRole("button", { name: kinds.settings(recruiters.name) })).toBeDefined();
  expect(screen.getByRole("button", { name: kinds.settings(kinds.nth(recruiters.name, 2)) })).toBeDefined();
});

test("Open leads to the list page with that view, and a built-in view to its own page", async () => {
  await openDashboard([placed(1, { view: recruiters.id }), placed(2, { view: pipeline.id })], {
    cuts: { [recruiters.id]: cutOf(recruiters), [pipeline.id]: cutOf(pipeline, { groups: [], matched: 0 }) },
  });

  const open = await screen.findByRole("link", { name: words.open(recruiters.name) });
  expect(open.getAttribute("href")).toBe(`${listPath(contactType)}?view=${recruiters.id}`);
  expect((await screen.findByRole("link", { name: words.open(pipeline.name) })).getAttribute("href")).toBe(pipelinePath);
});

test("a deleted view says so and offers to choose another in the Widget's settings", async () => {
  await openDashboard([placed(1, { view: testId(899) })]);

  const widget = await region(words.title);
  expect(await within(widget).findByText(words.gone.title)).toBeDefined();
  expect(within(widget).queryByRole("link", { name: words.open(words.title) })).toBeNull();
  fireEvent.click(within(widget).getByRole("button", { name: words.chooseAnother }));
  expect(await screen.findByRole("dialog", { name: kinds.settings(words.title) })).toBeDefined();
});

test("a view with no rows right now says so, and a type with no records offers to add one", async () => {
  await openDashboard([placed(1, { view: recruiters.id }), placed(2, { view: byKind.id })], {
    cuts: { [recruiters.id]: cutOf(recruiters, { groups: [], matched: 0, total: 4 }), [byKind.id]: cutOf(byKind, { groups: [], matched: 0, total: 0 }) },
  });

  const none = words.noMatches(contactType.labels.sentence.many, recruiters.name);
  expect(await within(await region(recruiters.name)).findByText(none.description)).toBeDefined();
  const empty = await region(byKind.name);
  expect(await within(empty).findByText(copy.lists.empty.none(contactType.labels.title.many))).toBeDefined();
  expect(within(empty).getByRole("link", { name: copy.records.page.new(contactType.labels) })).toBeDefined();
});

test("Show in the settings sends one options edit and reads that many rows", async () => {
  const api = await openDashboard([placed(1, { view: recruiters.id, show: 5 })], { cuts: { [recruiters.id]: cutOf(recruiters) } });

  fireEvent.click(await screen.findByRole("button", { name: kinds.settings(recruiters.name) }));
  fireEvent.click(await screen.findByRole("option", { name: words.shown(10) }));

  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PATCH", body: { options: { id: testId(1), options: { show: 10 } } } }]));
  await waitFor(() => expect(asked.some((url) => url.includes("show=10&"))).toBe(true));
});

test("the view picker has a heading for every record type, its views under it, and a way to the list where a type has none", async () => {
  const api = await openDashboard([placed(1, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) }, views: [recruiters, byKind, pipeline] });

  fireEvent.click(await screen.findByRole("button", { name: kinds.settings(recruiters.name) }));
  const menu = await screen.findByRole("dialog", { name: kinds.settings(recruiters.name) });
  fireEvent.click(await within(menu).findByRole("button", { name: `${words.options.view} ${recruiters.name}` }));

  const list = await within(menu).findByRole("listbox", { name: words.choose });
  const headings = [...list.querySelectorAll("[cmdk-group-heading]")].map((heading) => heading.textContent);
  expect(headings).toEqual(entityTypes.map((type) => type.labels.title.many));
  expect(within(list).getByRole("option", { name: recruiters.name }).getAttribute("aria-checked")).toBe("true");
  expect(within(list).getByRole("option", { name: pipeline.name })).toBeDefined();
  expect(within(list).getByRole("option", { name: words.saveOne(copy.terms.organization.title.many) })).toBeDefined();

  fireEvent.click(within(list).getByRole("option", { name: byKind.name }));
  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PATCH", body: { options: { id: testId(1), options: { view: byKind.id } } } }]));
});

const [recruiterKind, friendKind, mentorKind] = [testId(40), testId(41), testId(42)];
const dan = contact(4, "Dan Moss");
const onBoard: ListState = { ...defaultListState(contactType), viewType: "kanban", group: "kind", hiddenColumns: [mentorKind] };
const board = testView(4, { name: "Kinds Board", state: onBoard });
const boardCut = cutOf(board, {
  groups: [
    { key: recruiterKind, label: "Recruiter", rows: [ada, ben], count: 4 },
    { key: friendKind, label: "Friend", rows: [cleo], count: 1 },
    { key: mentorKind, label: "Mentor", rows: [], count: 2 },
    { key: null, label: "No Kind", rows: [], count: 0 },
  ],
  matched: 7,
  total: 9,
});

const columnsOf = (widget: HTMLElement) =>
  within(widget)
    .getAllByRole("list")
    .map((list) => [
      list.getAttribute("aria-labelledby")?.split(" ").map((id) => document.getElementById(id)?.textContent).join(" "),
      within(list).queryAllByRole("link").map((link) => link.textContent),
    ]);

test("a board view draws as a small board: its columns in order with the server's counts, hidden ones left out and counted, cards that open their records, and how many more each column holds", async () => {
  await openDashboard([placed(1, { view: board.id, show: 5 })], { cuts: { [board.id]: boardCut } });

  const widget = await region(board.name);
  const card = await within(widget).findByRole("link", { name: ada.values.name as string });
  expect(card.getAttribute("href")).toBe(recordPath(contactType, ada.id));
  expect(columnsOf(widget)).toEqual([
    ["Recruiter 4", ["Ada Park", "Ben Ito"]],
    ["Friend 1", ["Cleo Ruiz"]],
    ["No Kind 0", []],
  ]);
  const recruiter = card.closest("[data-slot=kanban-column]") as HTMLElement;
  expect(within(recruiter).getByText(words.columnMore(2))).toBeDefined();
  expect(within(widget).getByText(`${kinds.more(3, 7)} ${words.hiddenColumns(1)}`)).toBeDefined();
  expect(within(widget).queryByRole("button", { name: copy.lists.board.columnActions("Recruiter") })).toBeNull();
});

test("a board with every column hidden says so", async () => {
  const hidden = { ...onBoard, hiddenColumns: [recruiterKind, friendKind, mentorKind, "~none"] };
  const view = testView(5, { name: "Hidden Board", state: hidden });
  await openDashboard([placed(1, { view: view.id })], {
    cuts: { [view.id]: { ...boardCut, view, state: hidden, groups: boardCut.groups.map((group) => ({ ...group, rows: [] })) } },
  });

  const widget = await region(view.name);
  expect(await within(widget).findByText(copy.lists.board.allHiddenBody)).toBeDefined();
});

test("a card moved on the board by keys is saved with one write and shows in its new column at once, before the view is read again", async () => {
  const api = await openDashboard([placed(1, { view: board.id, show: 5 })], { cuts: { [board.id]: boardCut }, records: [ada, ben, cleo, dan], later: "hang" });

  const widget = await region(board.name);
  await dragByKeys(await within(widget).findByRole("link", { name: ben.values.name as string }), ["Space", "ArrowRight", "Space"]);

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/contacts/${ben.id}`, body: { kind: friendKind } }]));
  await waitFor(() => expect(asked.length).toBeGreaterThan(1));
  const [recruiter, friend] = columnsOf(widget);
  expect(recruiter).toEqual(["Recruiter 3", ["Ada Park"]]);
  expect(friend?.[0]).toBe("Friend 2");
  expect(friend?.[1]).toEqual(expect.arrayContaining(["Ben Ito", "Cleo Ruiz"]));
});
