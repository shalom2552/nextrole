import {
  changeToast,
  contactType,
  copy,
  defaultListState,
  emptyEntityValues,
  type EntityRecord,
  entityTypes,
  type ListState,
  dayGroupLabel,
  dayOf,
  noneGroupKey,
  type Option,
  updatedKey,
  type SavedView,
  type Dashboard,
  type ViewCut,
  type Widget,
  defaultDashboard,
  taskType,
  viewWidgetTitle,
} from "@nextrole/shared";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { App } from "../../App";
import { dragByKeys } from "../../components/kanban-fixtures";
import { pipelinePath } from "../../applications/paths";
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
const everyContact: SavedView = { ...testView(7, { name: "All" }), key: "all" };

const onBoard: ListState = { ...defaultListState(contactType), viewType: "kanban", group: "kind", hiddenColumns: [testId(42)] };
const board = testView(4, { name: "Kinds Board", state: onBoard });
const byDay = testView(6, { name: "By Day", state: { ...defaultListState(contactType), group: updatedKey } });

const allViews = () => [byKind, recruiters, pipeline, board, byDay, everyContact];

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

const placed = (n: number, options: Record<string, unknown>): Widget => ({ id: testId(n), kind: savedView.slug, width: 2, home: "main", stack: 0, options });

interface Served {
  cuts?: Record<string, ViewCut | (() => ViewCut)>;
  views?: SavedView[];
  records?: EntityRecord[];
  tasks?: EntityRecord[];
  lists?: Record<string, Option[]>;
  later?: "hang" | "never";
}

let asked: string[] = [];
let served: ReturnType<typeof fakeEntitiesApi> | undefined;

function widgetWidth(width: number) {
  document.documentElement.style.setProperty("--container-widget-table", "30rem");
  document.documentElement.style.fontSize = "16px";
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.dataset.slot === "saved-view" ? width : 0;
  });
}

beforeEach(() => widgetWidth(700));

afterEach(() => {
  document.documentElement.style.removeProperty("--container-widget-table");
  document.documentElement.style.removeProperty("font-size");
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  asked = [];
});

async function openDashboard(widgets: Widget[], { cuts = {}, views = allViews(), records = [], tasks = [], lists = {}, later }: Served = {}) {
  const dashboard: Dashboard = { ...defaultDashboard, widgets };
  const api = fakeEntitiesApi({
    records: { contacts: structuredClone(records), tasks: structuredClone(tasks) },
    dashboard,
    lists,
    fallback: async (url) => {
      const cut = url.match(/^\/api\/views\/([^/]+)\/cut\?(.+)$/);
      if (cut) {
        asked.push(url);
        if (later === "hang" && asked.length > 1) return new Promise<Response>(() => {});
        if (later === "never") return new Promise<Response>(() => {});
        const found = cuts[cut[1] as string];
        return found ? Response.json(typeof found === "function" ? found() : found) : Response.json({ message: copy.lists.views.gone }, { status: 404 });
      }
      const options = lists[url.match(/^\/api\/option-lists\/([^/]+)$/)?.[1] ?? ""];
      if (options) return Response.json(options);
      const typed = url.match(/^\/api\/views\?entityType=(.+)$/);
      if (typed) return Response.json(views.filter((view) => view.entityType === typed[1]));
      return answerEmpty(url);
    },
  });
  served = api;
  vi.stubGlobal("fetch", api.fetch);
  render(<App />);
  await screen.findByRole("heading", { level: 1, name: copy.app.nav.dashboard });
  return api;
}

const region = (name: string) => screen.findByRole("region", { name });

test("Saved View is a known kind from its file alone, placed as often as you like", async () => {
  expect(widgetKinds).toContain(savedView);
  await openDashboard([placed(1, { view: recruiters.id }), placed(2, { view: recruiters.id }), placed(3, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) } });

  expect(await region(kinds.nth(viewWidgetTitle(recruiters), 3))).toBeDefined();
});

test("the header is the view's name and the view's type from the first frame, before its rows arrive, and a board waits as columns", async () => {
  await openDashboard([placed(1, { view: recruiters.id }), placed(2, { view: board.id })], { later: "never" });

  const table = await region(viewWidgetTitle(recruiters));
  const kanban = await region(viewWidgetTitle(board));
  expect(asked).toHaveLength(2);
  expect(within(table).getByRole("status").dataset.slot).not.toBe("kanban-loading");
  expect(within(kanban).getByRole("status").dataset.slot).toBe("kanban-loading");
  expect(screen.queryByRole("region", { name: words.title })).toBeNull();
});

test("it draws the view's rows as the list does: each a link to its record, band heads with their full counts, and how many of how many", async () => {
  await openDashboard([placed(1, { view: byKind.id, show: 5 })], { cuts: { [byKind.id]: groupedCut } });

  const widget = await region(viewWidgetTitle(byKind));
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

  const widget = await region(viewWidgetTitle(recruiters));
  await within(widget).findByRole("link", { name: ada.values.name as string });
  expect(within(widget).queryByText(kinds.more(2, 2))).toBeNull();
});

test("the header and every control are named by the view, and two Widgets of one view get a number", async () => {
  await openDashboard([placed(1, { view: recruiters.id }), placed(2, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) } });

  expect(await region(viewWidgetTitle(recruiters))).toBeDefined();
  expect(await region(kinds.nth(viewWidgetTitle(recruiters), 2))).toBeDefined();
  expect(screen.getByRole("button", { name: kinds.settings(viewWidgetTitle(recruiters)) })).toBeDefined();
  expect(screen.getByRole("button", { name: kinds.settings(kinds.nth(viewWidgetTitle(recruiters), 2)) })).toBeDefined();
});

test("Open leads to the list page with that view, a built-in view to its own page, and All to the list on All", async () => {
  await openDashboard([placed(1, { view: recruiters.id }), placed(2, { view: pipeline.id }), placed(3, { view: everyContact.id })], {
    cuts: { [recruiters.id]: cutOf(recruiters), [pipeline.id]: cutOf(pipeline, { groups: [], matched: 0 }), [everyContact.id]: cutOf(everyContact) },
  });

  const open = await screen.findByRole("link", { name: words.open(viewWidgetTitle(recruiters)) });
  expect(open.getAttribute("href")).toBe(`${listPath(contactType)}?view=${recruiters.id}`);
  expect((await screen.findByRole("link", { name: words.open(viewWidgetTitle(pipeline)) })).getAttribute("href")).toBe(pipelinePath);
  expect((await screen.findByRole("link", { name: words.open(copy.lists.views.allOf(contactType.labels.title.many)) })).getAttribute("href")).toBe(`${listPath(contactType)}?view=all`);
});

test("a deleted view says so and offers to choose another in the Widget's settings", async () => {
  await openDashboard([placed(1, { view: testId(899) })]);

  const widget = await region(words.title);
  expect(await within(widget).findByText(words.gone.title)).toBeDefined();
  expect(within(widget).queryByRole("link", { name: words.open(words.title) })).toBeNull();
  fireEvent.click(within(widget).getByRole("button", { name: words.chooseAnother }));
  const picker = await screen.findByRole("dialog", { name: words.choose });
  expect(await within(picker).findByRole("listbox", { name: words.choose })).toBeDefined();
});

test("a Widget with no view chosen opens the view choices from its own button", async () => {
  const api = await openDashboard([placed(1, { view: null })]);

  const widget = await region(words.title);
  fireEvent.click(await within(widget).findByRole("button", { name: words.choose }));
  const picker = await screen.findByRole("dialog", { name: words.choose });
  fireEvent.click(await within(await within(picker).findByRole("listbox", { name: words.choose })).findByRole("option", { name: recruiters.name }));

  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PATCH", body: { options: { id: testId(1), options: { view: recruiters.id } } } }]));
});

test("a view with no rows right now says so, and a type with no records offers to add one", async () => {
  await openDashboard([placed(1, { view: recruiters.id }), placed(2, { view: byKind.id })], {
    cuts: { [recruiters.id]: cutOf(recruiters, { groups: [], matched: 0, total: 4 }), [byKind.id]: cutOf(byKind, { groups: [], matched: 0, total: 0 }) },
  });

  const none = words.noMatches(contactType.labels.sentence.many, recruiters.name);
  expect(await within(await region(viewWidgetTitle(recruiters))).findByText(none.description)).toBeDefined();
  const empty = await region(viewWidgetTitle(byKind));
  expect(await within(empty).findByText(copy.lists.empty.none(contactType.labels.title.many))).toBeDefined();
  expect(within(empty).getByRole("link", { name: copy.records.page.new(contactType.labels) })).toBeDefined();
});

test("Show in the settings sends one options edit and reads that many rows", async () => {
  const api = await openDashboard([placed(1, { view: recruiters.id, show: 5 })], { cuts: { [recruiters.id]: cutOf(recruiters) } });

  fireEvent.click(await screen.findByRole("button", { name: kinds.settings(viewWidgetTitle(recruiters)) }));
  fireEvent.click(await screen.findByRole("radio", { name: "10" }));

  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PATCH", body: { options: { id: testId(1), options: { show: 10 } } } }]));
  await waitFor(() => expect(asked.some((url) => url.includes("show=10&"))).toBe(true));
});

test("the settings list View first, with no row highlighted when they open, and picking the Show a Widget already has writes nothing", async () => {
  const api = await openDashboard([placed(1, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) } });

  fireEvent.click(await screen.findByRole("button", { name: kinds.settings(viewWidgetTitle(recruiters)) }));
  const menu = await screen.findByRole("dialog", { name: kinds.settings(viewWidgetTitle(recruiters)) });
  const options = await within(menu).findAllByRole("option");
  expect(options[0]?.textContent).toBe(`${words.options.view}${recruiters.name}`);
  expect(options.some((option) => option.getAttribute("aria-selected") === "true")).toBe(false);
  fireEvent.click(within(menu).getByRole("radio", { name: "5" }));
  await act(async () => {});

  expect(api.dashboard.writes).toEqual([]);
});

test("the view picker has a heading for every record type with views, its views under it, and a way to the list where a type has none", async () => {
  const api = await openDashboard([placed(1, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) }, views: [recruiters, byKind, pipeline] });

  fireEvent.click(await screen.findByRole("button", { name: kinds.settings(viewWidgetTitle(recruiters)) }));
  const menu = await screen.findByRole("dialog", { name: kinds.settings(viewWidgetTitle(recruiters)) });
  fireEvent.click(await within(menu).findByRole("option", { name: `${words.options.view}${recruiters.name}` }));

  const list = await within(await screen.findByRole("dialog", { name: words.choose })).findByRole("listbox", { name: words.choose });
  const headings = [...list.querySelectorAll("[cmdk-group-heading]")].map((heading) => heading.textContent);
  expect(headings).toEqual(entityTypes.filter((type) => type.capabilities.savedViews).map((type) => type.labels.title.many));
  expect(within(list).getByRole("option", { name: recruiters.name }).getAttribute("aria-checked")).toBe("true");
  expect(within(list).getByRole("option", { name: pipeline.name })).toBeDefined();
  expect(within(list).getByRole("option", { name: words.saveOne(copy.terms.organization.title.many) })).toBeDefined();

  fireEvent.click(within(list).getByRole("option", { name: byKind.name }));
  await waitFor(() => expect(api.dashboard.writes).toEqual([{ method: "PATCH", body: { options: { id: testId(1), options: { view: byKind.id } } } }]));
});

test("a view search that matches nothing still offers a way to save a view in every type", async () => {
  await openDashboard([placed(1, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) }, views: [recruiters, byKind, pipeline] });

  fireEvent.click(await screen.findByRole("button", { name: kinds.settings(viewWidgetTitle(recruiters)) }));
  const menu = await screen.findByRole("dialog", { name: kinds.settings(viewWidgetTitle(recruiters)) });
  fireEvent.click(await within(menu).findByRole("option", { name: `${words.options.view}${recruiters.name}` }));
  const picker = await screen.findByRole("dialog", { name: words.choose });
  await within(picker).findByRole("option", { name: recruiters.name });
  fireEvent.change(within(picker).getByLabelText(words.search), { target: { value: "zzz" } });

  const saves = entityTypes.filter((type) => type.capabilities.savedViews).map((type) => words.saveOne(type.labels.title.many));
  await waitFor(() =>
    expect(
      within(picker)
        .getAllByRole("option")
        .map((row) => row.textContent),
    ).toEqual(saves),
  );
});

test("each word typed in the view search matches the view's name or its type", async () => {
  await openDashboard([placed(1, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) }, views: [recruiters, byKind, pipeline] });

  fireEvent.click(await screen.findByRole("button", { name: kinds.settings(viewWidgetTitle(recruiters)) }));
  const menu = await screen.findByRole("dialog", { name: kinds.settings(viewWidgetTitle(recruiters)) });
  fireEvent.click(await within(menu).findByRole("option", { name: `${words.options.view}${recruiters.name}` }));
  const picker = await screen.findByRole("dialog", { name: words.choose });
  await within(picker).findByRole("option", { name: recruiters.name });
  fireEvent.change(within(picker).getByLabelText(words.search), { target: { value: "contacts rec" } });

  await waitFor(() =>
    expect(
      within(picker)
        .getAllByRole("option")
        .map((row) => row.textContent),
    ).toEqual([recruiters.name]),
  );
});

const [recruiterKind, friendKind, mentorKind] = [testId(40), testId(41), testId(42)];
const dan = contact(4, "Dan Moss");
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
      list
        .getAttribute("aria-labelledby")
        ?.split(" ")
        .map((id) => document.getElementById(id)?.textContent)
        .join(" "),
      within(list)
        .queryAllByRole("link")
        .map((link) => link.textContent),
    ]);

test("a board view draws as a small board: its columns in order with the server's counts, hidden ones left out and counted, cards that open their records, and how many more each column holds", async () => {
  await openDashboard([placed(1, { view: board.id, show: 5 })], { cuts: { [board.id]: boardCut } });

  const widget = await region(viewWidgetTitle(board));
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
  const hidden = { ...onBoard, hiddenColumns: [recruiterKind, friendKind, mentorKind, noneGroupKey] };
  const view = testView(5, { name: "Hidden Board", state: hidden });
  await openDashboard([placed(1, { view: view.id })], {
    views: [view],
    cuts: { [view.id]: { ...boardCut, view, state: hidden, groups: boardCut.groups.map((group) => ({ ...group, rows: [] })) } },
  });

  const widget = await region(viewWidgetTitle(view));
  expect(await within(widget).findByText(copy.lists.board.allHiddenBody)).toBeDefined();
});

test("a card moved on the board by keys is saved with one write and shows in its new column at once, before the view is read again", async () => {
  const api = await openDashboard([placed(1, { view: board.id, show: 5 })], { cuts: { [board.id]: boardCut }, records: [ada, ben, cleo, dan], later: "hang" });

  const widget = await region(viewWidgetTitle(board));
  await dragByKeys(await within(widget).findByRole("link", { name: ben.values.name as string }), ["Space", "ArrowRight", "Space"]);

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/contacts/${ben.id}`, body: { kind: friendKind } }]));
  await waitFor(() => expect(asked.length).toBeGreaterThan(1));
  const [recruiter, friend] = columnsOf(widget);
  expect(recruiter).toEqual(["Recruiter 3", ["Ada Park"]]);
  expect(friend?.[0]).toBe("Friend 2");
  expect(friend?.[1]).toEqual(expect.arrayContaining(["Ben Ito", "Cleo Ruiz"]));
});

test("a board's cards are compact: the title and the first of the view's card fields that has a value, and N more opens the view", async () => {
  const carded = testView(7, { name: "Carded Board", state: { ...onBoard, hiddenColumns: [], cardFields: ["email", "phone"] } });
  const withPhone = { ...ada, values: { ...ada.values, phone: "555 0101" } };
  const withBoth = { ...ben, values: { ...ben.values, email: "ben@example.com", phone: "555 0102" } };
  await openDashboard([placed(1, { view: carded.id, show: 5 })], {
    views: [carded],
    cuts: { [carded.id]: cutOf(carded, { state: carded.state, groups: [{ key: recruiterKind, label: "Recruiter", rows: [withPhone, withBoth], count: 4 }], matched: 4, total: 4 }) },
  });

  const widget = await region(viewWidgetTitle(carded));
  await within(widget).findByText("555 0101");
  const cards = within(widget)
    .getAllByRole("link")
    .filter((link) => link.dataset.slot === "kanban-card");
  expect(cards.map((card) => [...card.children].map((line) => line.textContent))).toEqual([
    ["Ada Park", "555 0101"],
    ["Ben Ito", "ben@example.com"],
  ]);
  expect(
    within(widget)
      .getByRole("link", { name: words.columnMore(2) })
      .getAttribute("href"),
  ).toBe(`${listPath(contactType)}?view=${carded.id}`);
});

test("a day band is worded in the browser from its key, as the list page words it", async () => {
  await openDashboard([placed(1, { view: byDay.id })], {
    cuts: { [byDay.id]: cutOf(byDay, { groups: [{ key: "2026-03-04", label: "Server Words", rows: [ada], count: 1 }], matched: 1, total: 1 }) },
  });

  const widget = await region(viewWidgetTitle(byDay));
  await within(widget).findByRole("link", { name: ada.values.name as string });
  expect([...widget.querySelectorAll("th[scope=rowgroup]")].map((band) => band.textContent)).toEqual([`${dayGroupLabel("2026-03-04", dayOf(new Date()))}1`]);
});

const task = (n: number, title: string, state = "open") => testRecord(n, { title, day: null, state, notes: null, links: [] });
const todo = testView(10, { name: copy.lists.views.todo, entityType: taskType.slug, state: { ...defaultListState(taskType), filters: [{ field: "state", type: "fixed", values: ["open"] }] } });
const everyTask: SavedView = { ...testView(11, { name: "All", entityType: taskType.slug }), key: "all" };
const taskViews = () => [everyTask, todo, recruiters];

function tasksCut(view: SavedView, open: boolean) {
  return () => {
    const rows = (served?.records.tasks ?? []).filter((one) => !open || one.values.state === "open");
    return cutOf(view, { groups: [{ key: null, label: null, rows, count: rows.length }], matched: rows.length, total: rows.length });
  };
}

const cutReads = (id: string) => asked.filter((url) => url.startsWith(`/api/views/${id}/cut?`)).length;
const tickOf = (box: HTMLElement, title: string) => within(box).getByRole("checkbox", { name: title });

test("a Widget on To Do has a tick on each row; a tick is one write, the view is read again and the row stays, ticked, until the Widget loads again, with Undo on the toast", async () => {
  const api = await openDashboard([placed(1, { view: todo.id })], {
    views: taskViews(),
    tasks: [task(1, "Renew the domain"), task(2, "Tidy the desk")],
    cuts: { [todo.id]: tasksCut(todo, true) },
  });
  const widget = await region(viewWidgetTitle(todo));
  await within(widget).findByRole("link", { name: /Renew the domain/ });
  const reads = cutReads(todo.id);

  fireEvent.click(tickOf(widget, "Renew the domain"));

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/tasks/${testId(1)}`, body: { state: "done" } }]));
  await waitFor(() => expect(cutReads(todo.id)).toBeGreaterThan(reads));
  await waitFor(() => expect(tickOf(widget, "Renew the domain").getAttribute("aria-checked")).toBe("true"));
  expect(
    within(widget)
      .getAllByRole("checkbox")
      .map((box) => box.getAttribute("aria-label")),
  ).toEqual(["Renew the domain", "Tidy the desk"]);
  const toast = (await screen.findByText(changeToast({ kind: "done", thing: copy.terms.task }) as string)).closest("li") as HTMLElement;
  expect(within(toast).getByRole("button", { name: copy.common.undo })).toBeDefined();
});

test("on a view that shows done Tasks a done row is ticked and struck, and a tick keeps the row in place", async () => {
  await openDashboard([placed(1, { view: everyTask.id })], {
    views: taskViews(),
    tasks: [task(1, "Renew the domain"), task(2, "Tidy the desk", "done")],
    cuts: { [everyTask.id]: tasksCut(everyTask, false) },
  });
  const widget = await region(copy.lists.views.allOf(taskType.labels.title.many));
  const tidy = await within(widget).findByRole("link", { name: /Tidy the desk/ });
  expect(tickOf(widget, "Tidy the desk").getAttribute("aria-checked")).toBe("true");
  expect(tidy.className).toContain("line-through");

  fireEvent.click(tickOf(widget, "Renew the domain"));

  await waitFor(() => expect(tickOf(widget, "Renew the domain").getAttribute("aria-checked")).toBe("true"));
  await waitFor(() => expect(within(widget).getByRole("link", { name: /Renew the domain/ }).className).toContain("line-through"));
});

test("a ticked row is struck with its tick, before the write answers", async () => {
  await openDashboard([placed(1, { view: everyTask.id })], {
    views: taskViews(),
    tasks: [task(1, "Renew the domain")],
    cuts: { [everyTask.id]: tasksCut(everyTask, false) },
  });
  const widget = await region(copy.lists.views.allOf(taskType.labels.title.many));
  await within(widget).findByRole("link", { name: /Renew the domain/ });
  const rest = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (init?.method === "PATCH" ? new Promise<Response>(() => {}) : rest(url, init)));

  fireEvent.click(tickOf(widget, "Renew the domain"));

  await waitFor(() => expect(tickOf(widget, "Renew the domain").getAttribute("aria-checked")).toBe("true"));
  expect(within(widget).getByRole("link", { name: /Renew the domain/ }).className).toContain("line-through");
});

test("a tick stays ticked once its write is saved, while the view is still being read again", async () => {
  await openDashboard([placed(1, { view: everyTask.id })], {
    views: taskViews(),
    tasks: [task(1, "Renew the domain"), task(2, "Tidy the desk")],
    cuts: { [everyTask.id]: tasksCut(everyTask, false) },
  });
  const widget = await region(copy.lists.views.allOf(taskType.labels.title.many));
  await within(widget).findByRole("link", { name: /Renew the domain/ });
  const rest = globalThis.fetch;
  let written = false;
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    if (init?.method === "PATCH") written = true;
    else if (written && url.startsWith(`/api/views/${everyTask.id}/cut?`)) return new Promise<Response>(() => {});
    return rest(url, init);
  });

  fireEvent.click(tickOf(widget, "Renew the domain"));

  await waitFor(() => expect(served?.writes.filter((write) => write.method === "PATCH")).toHaveLength(1));
  await screen.findByText(changeToast({ kind: "done", thing: copy.terms.task }) as string);
  expect(tickOf(widget, "Renew the domain").getAttribute("aria-checked")).toBe("true");
  expect(within(widget).getByRole("link", { name: /Renew the domain/ }).className).toContain("line-through");
});

test("a Tasks Widget has the Add Task row: Enter adds the Task, the view is read again and the new row shows", async () => {
  const api = await openDashboard([placed(1, { view: todo.id })], {
    views: taskViews(),
    tasks: [task(1, "Renew the domain")],
    cuts: { [todo.id]: tasksCut(todo, true) },
  });
  const widget = await region(viewWidgetTitle(todo));
  await within(widget).findByRole("link", { name: /Renew the domain/ });
  const reads = cutReads(todo.id);

  const add = within(widget).getByRole("textbox", { name: copy.records.tasks.add });
  fireEvent.change(add, { target: { value: "Call Nora" } });
  fireEvent.keyDown(add, { key: "Enter" });

  await waitFor(() => expect(api.writes).toEqual([{ method: "POST", url: "/api/entities/tasks", body: { title: "Call Nora" } }]));
  await waitFor(() => expect(cutReads(todo.id)).toBeGreaterThan(reads));
  expect(await within(widget).findByRole("link", { name: /Call Nora/ })).toBeDefined();
});

test("a Widget on a view of another type has no tick and no add row", async () => {
  await openDashboard([placed(1, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) } });

  const widget = await region(viewWidgetTitle(recruiters));
  await within(widget).findByRole("link", { name: ada.values.name as string });
  expect(within(widget).queryByRole("checkbox")).toBeNull();
  expect(within(widget).queryByRole("textbox")).toBeNull();
});

test("the view picker lists a type's own views before its All view, so To Do comes first under Tasks", async () => {
  await openDashboard([placed(1, { view: null })], { views: taskViews() });

  fireEvent.click(await within(await region(words.title)).findByRole("button", { name: words.choose }));
  const list = await within(await screen.findByRole("dialog", { name: words.choose })).findByRole("listbox", { name: words.choose });
  const tasks = (await within(list).findByRole("option", { name: todo.name })).closest("[cmdk-group]") as HTMLElement;
  expect(
    within(tasks)
      .getAllByRole("option")
      .map((option) => option.textContent),
  ).toEqual([todo.name, copy.lists.views.allOf(taskType.labels.title.many)]);
});

test("in Edit mode a press on a tick or in the add row writes nothing and never lifts the card", async () => {
  const box = Element.prototype.getBoundingClientRect;
  Object.assign(Element.prototype, { setPointerCapture: vi.fn() });
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    if (this.matches("[data-tick]")) return new DOMRect(20, 100, 16, 16);
    if (this.matches("[data-slot=add-task]")) return new DOMRect(0, 50, 300, 44);
    return this.matches("[data-dashboard-scroller]") ? new DOMRect(0, 0, 1000, 800) : box.call(this);
  });
  onTestFinished(() => {
    Reflect.deleteProperty(Element.prototype, "setPointerCapture");
  });
  const api = await openDashboard([placed(1, { view: todo.id })], { views: taskViews(), tasks: [task(1, "Renew the domain")], cuts: { [todo.id]: tasksCut(todo, true) } });
  await within(await region(viewWidgetTitle(todo))).findByRole("link", { name: /Renew the domain/ });
  fireEvent.click(await screen.findByRole("button", { name: kinds.edit.editDashboard }));
  await screen.findByRole("button", { name: kinds.edit.done });
  const card = (await region(viewWidgetTitle(todo))).closest("[data-slot=dashboard-widget]")?.querySelector("[data-slot=card]") as HTMLElement;
  const lifted = () => document.querySelectorAll("[data-drop-slot], [data-slot=widget-overlay]").length;

  for (const [x, y] of [
    [28, 108],
    [150, 70],
  ] as const) {
    fireEvent.pointerDown(card, { pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse", clientX: x, clientY: y });
    fireEvent.pointerMove(window, { pointerId: 1, pointerType: "mouse", clientX: x + 40, clientY: y + 40 });
    expect(lifted()).toBe(0);
    fireEvent.pointerUp(window, { pointerId: 1, pointerType: "mouse", clientX: x + 40, clientY: y + 40 });
  }
  fireEvent.pointerDown(card, { pointerId: 1, isPrimary: true, button: 0, pointerType: "mouse", clientX: 150, clientY: 300 });
  fireEvent.pointerMove(window, { pointerId: 1, pointerType: "mouse", clientX: 190, clientY: 340 });
  expect(lifted()).toBe(2);
  fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  fireEvent.pointerUp(window, { pointerId: 1, pointerType: "mouse", clientX: 190, clientY: 340 });
  expect(api.writes).toEqual([]);
});

test("a Tasks board in a Widget has the tick on each card, outside the card's link, and a done card is struck", async () => {
  const onStatus = testView(12, { name: "Tasks Board", entityType: taskType.slug, state: { ...defaultListState(taskType), viewType: "kanban", group: "state" } });
  const [renew, tidy] = [task(1, "Renew the domain"), task(2, "Tidy the desk", "done")];
  await openDashboard([placed(1, { view: onStatus.id })], {
    views: [onStatus],
    tasks: [renew, tidy],
    cuts: {
      [onStatus.id]: cutOf(onStatus, {
        groups: [
          { key: "open", label: "Open", rows: [renew], count: 1 },
          { key: "done", label: "Done", rows: [tidy], count: 1 },
        ],
      }),
    },
  });

  const widget = await region(viewWidgetTitle(onStatus));
  const card = await within(widget).findByRole("link", { name: /Tidy the desk/ });
  const tick = tickOf(widget, "Tidy the desk");
  expect([card.contains(tick), tick.getAttribute("aria-checked")]).toEqual([false, "true"]);
  expect(card.innerHTML).toContain("line-through");
  expect(tickOf(widget, "Renew the domain").getAttribute("aria-checked")).toBe("false");
});

test("Choose a View gives every view its view-type icon", async () => {
  await openDashboard([placed(1, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) }, views: [recruiters, board] });

  fireEvent.click(await screen.findByRole("button", { name: kinds.settings(viewWidgetTitle(recruiters)) }));
  const menu = await screen.findByRole("dialog", { name: kinds.settings(viewWidgetTitle(recruiters)) });
  fireEvent.click(await within(menu).findByRole("option", { name: `${words.options.view}${recruiters.name}` }));

  const list = await within(await screen.findByRole("dialog", { name: words.choose })).findByRole("listbox", { name: words.choose });
  const tableIcon = within(list).getByRole("option", { name: recruiters.name }).querySelector("svg")?.innerHTML;
  const boardIcon = within(list).getByRole("option", { name: board.name }).querySelector("svg")?.innerHTML;
  expect(tableIcon).toBeTruthy();
  expect(boardIcon).toBeTruthy();
  expect(tableIcon).not.toBe(boardIcon);
});

test("adding the first Task in an empty Tasks widget keeps focus and typed text in the add row", async () => {
  await openDashboard([placed(1, { view: todo.id })], {
    views: taskViews(),
    tasks: [],
    cuts: { [todo.id]: tasksCut(todo, true) },
  });

  const widget = await region(viewWidgetTitle(todo));
  const input = (await within(widget).findByRole("textbox", { name: copy.records.tasks.add })) as HTMLInputElement;
  act(() => input.focus());
  fireEvent.change(input, { target: { value: "First task" } });
  fireEvent.keyDown(input, { key: "Enter" });
  fireEvent.change(input, { target: { value: "Second draft" } });

  await within(widget).findByRole("link", { name: /First task/ });
  expect(document.activeElement).toBe(input);
  expect(input.isConnected).toBe(true);
  expect(input.value).toBe("Second draft");
});

const cellEdit = (box: HTMLElement, label: string, name: string) => within(box).findByRole("button", { name: copy.lists.tableEdit.editCell(label, name) });
const phoneLabel = copy.records.fields.phone;

test("a cell edited in a table Widget is one write, and its new value shows before the view is read again", async () => {
  const api = await openDashboard([placed(1, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) }, records: [ada, ben], later: "hang" });
  const widget = await region(viewWidgetTitle(recruiters));

  fireEvent.click(await cellEdit(widget, phoneLabel, "Ada Park"));
  const box = within(widget).getByRole("textbox", { name: phoneLabel });
  fireEvent.change(box, { target: { value: "+972501234567" } });
  fireEvent.keyDown(box, { key: "Enter" });

  await waitFor(() => expect(api.writes).toEqual([{ method: "PATCH", url: `/api/entities/contacts/${ada.id}`, body: { phone: "+972501234567" } }]));
  await waitFor(() => expect(asked.length).toBeGreaterThan(1));
  const row = within(widget).getByRole("link", { name: "Ada Park" }).closest("tr") as HTMLElement;
  await waitFor(() => expect(row.querySelector("a[href^='tel:']")).not.toBeNull());
  expect(within(widget).queryByRole("textbox")).toBeNull();
});

test("an edit that takes a row out of the Widget's view drops the row and offers Undo", async () => {
  const kindsList: Option[] = ["Recruiter", "Friend"].map((name, at) => ({ id: testId(40 + at), name, position: at, color: testId(1), extras: {} }));
  const ofKind = (record: EntityRecord): EntityRecord => ({ ...record, values: { ...record.values, kind: recruiterKind } });
  const view = testView(12, { name: "Only Recruiters", state: { ...defaultListState(contactType), filters: [{ field: "kind", type: "options", ids: [recruiterKind] }] } });
  await openDashboard([placed(1, { view: view.id })], {
    views: [view],
    records: [ofKind(ada), ofKind(ben)],
    lists: { "contact-kinds": kindsList },
    cuts: {
      [view.id]: () => {
        const rows = (served?.records.contacts ?? []).filter((one) => one.values.kind === recruiterKind);
        return cutOf(view, { groups: [{ key: null, label: null, rows, count: rows.length }], matched: rows.length, total: 2 });
      },
    },
  });
  const widget = await region(viewWidgetTitle(view));

  fireEvent.click(await cellEdit(widget, copy.terms.kind.title.one, "Ada Park"));
  fireEvent.click(await screen.findByRole("option", { name: "Friend" }));

  await waitFor(() => expect(within(widget).queryByRole("link", { name: "Ada Park" })).toBeNull());
  expect(within(widget).getByRole("link", { name: "Ben Ito" })).toBeDefined();
  expect(await screen.findByRole("button", { name: copy.common.undo })).toBeDefined();
});

test("a narrow Widget's stacked rows have no cells to edit, and in Edit mode the table takes no press", async () => {
  await openDashboard([placed(1, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) } });
  const cell = await cellEdit(await region(viewWidgetTitle(recruiters)), phoneLabel, "Ada Park");
  expect(cell.closest("[inert]")).toBeNull();
  fireEvent.click(await screen.findByRole("button", { name: kinds.edit.editDashboard }));
  await screen.findByRole("button", { name: kinds.edit.done });
  expect((await cellEdit(await region(viewWidgetTitle(recruiters)), phoneLabel, "Ada Park")).closest("[inert]")).not.toBeNull();

  cleanup();
  widgetWidth(400);
  await openDashboard([placed(1, { view: recruiters.id })], { cuts: { [recruiters.id]: cutOf(recruiters) } });
  const narrow = await region(viewWidgetTitle(recruiters));
  await within(narrow).findByRole("link", { name: /Ada Park/ });
  expect(narrow.querySelector("[data-slot=cell-edit]")).toBeNull();
});
