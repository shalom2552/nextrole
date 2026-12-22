import { allViewKey, changeToast, copy, count as countOf, defaultListState, type EntityType, entityTypes, type Option, optionLists, type SavedView } from "@nextrole/shared";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { App } from "../App";
import { testCustomField } from "../custom-fields/fake-api";
import { fakeOptionListsApi, testId, testPalette } from "../option-lists/fake-api";
import { fakeViewsApi, testView } from "../views/fake-api";
import {
  api,
  bands,
  box,
  headers,
  hold,
  json,
  kinds,
  openAddress,
  organizationsTitle,
  places,
  resetPage,
  serve,
  shownText,
  titledRecords,
  titleLabel,
  titles,
  toastOf,
  typeInto,
} from "./entity-pages-fixtures";

const type = entityTypes.find((entry) => entry.slug === "organizations") as EntityType;
const titleHeader = titleLabel(type);
const stageList = testId(700);
const [seed, seriesA] = ["Seed", "Series A"].map((name, index) => ({ id: testId(710 + index), name, position: index, color: "gray", extras: {} })) as [Option, Option];
const score = testCustomField(81, { entityType: "organizations", label: "Score", kind: "number", min: null, max: null, showInTable: true });
const stage = testCustomField(82, { entityType: "organizations", label: "Funding", kind: "list", list: stageList, several: false });
const records = titledRecords(type, [
  [91, "Alpha Works", { [score.id]: 10, [stage.id]: seed.id }],
  [92, "Beta Labs", { [score.id]: 50, [stage.id]: seriesA.id }],
  [93, "Gamma Labs", { [score.id]: 70 }],
  [94, "Delta Labs", {}],
]);
const all = ["Alpha Works", "Beta Labs", "Delta Labs", "Gamma Labs"];
const labs = ["Beta Labs", "Delta Labs", "Gamma Labs"];
const scored = ["Beta Labs", "Gamma Labs"];
const builtIns = type.fields.filter((field) => field.kind !== "richText").map((field) => field.label);
const viewOf = (n: number, name: string, state: Partial<SavedView["state"]> = {}) => testView(n, { name, entityType: "organizations", state: { ...defaultListState(type), ...state } });
let views: ReturnType<typeof fakeViewsApi>;
let fetchViews: (url: string, init?: RequestInit) => Promise<Response>;

function serveViews(saved: SavedView[] = []) {
  const lists = fakeOptionListsApi(optionLists, {
    palette: structuredClone(testPalette),
    "organization-kinds": structuredClone(kinds),
    locations: structuredClone(places),
    [stageList]: [structuredClone(seed), structuredClone(seriesA)],
  });
  lists.userLists.push({ id: stageList, title: "Stages", colored: false });
  views = fakeViewsApi(structuredClone(saved), lists.fetch);
  fetchViews = views.fetch;
  serve({ records: structuredClone(records), fallback: (url, init) => fetchViews(url, init) }, [score, stage]);
}

beforeEach(() => serveViews());
afterEach(resetPage);

async function openTypeList(search = "") {
  await openAddress(`/organizations${search ? `?${search}` : ""}`);
  await screen.findByRole("heading", { level: 1, name: organizationsTitle });
  await screen.findAllByRole("link", { name: /Works|Labs/ });
}

const tab = (name: string) => screen.getByRole("tab", { name });
const unsaved = (name: string) => (tab(name).getAttribute("aria-describedby") ?? "").split(" ").some((id) => document.getElementById(id)?.textContent === copy.lists.views.unsaved);
const selected = () => {
  const current = screen.queryAllByRole("tab").find((tab) => tab.getAttribute("aria-selected") === "true");
  return current && shownText(current);
};
const params = () => Object.fromEntries(new URLSearchParams(window.location.search));
const menu = () => screen.findByRole("dialog", { name: copy.lists.views.options });
const nameBox = async () => within(await menu()).getByRole("textbox", { name: copy.lists.views.name }) as HTMLTextAreaElement;
const pause = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

async function openMenu(name: string) {
  fireEvent.click(tab(name));
  return menu();
}

const settings = {
  filters: [{ field: score.id, type: "number", op: "between", from: 20, to: null }],
  sort: { field: score.id, direction: "desc" },
  group: stage.id,
  columns: [stage.id],
} as const;
const settingsParams = `filters=${json(settings.filters)}&sort=${json(settings.sort)}&group=${json(settings.group)}&cols=${json(settings.columns)}`;

function expectSettingsShown() {
  expect(titles()).toEqual(["Beta Labs", "Gamma Labs"]);
  expect(bands()).toEqual(["Series A1", `${copy.lists.state.noValue("Funding")}1`]);
  expect(headers()).toEqual([titleHeader]);
  expect(screen.getByRole("button", { name: copy.lists.filter.active(copy.lists.filter.title, 1) })).toBeDefined();
}

test("Save as view keeps a one-ended filter, sort, group, view type and columns; All and back restore them", async () => {
  await openTypeList(settingsParams);
  expectSettingsShown();

  fireEvent.click(screen.getByRole("button", { name: copy.lists.views.saveAs }));

  await waitFor(() => expect(selected()).toBe(copy.lists.views.defaultName(1)));
  expect(views.views).toHaveLength(1);
  expect(screen.queryByText(changeToast({ kind: "added", thing: copy.terms.view }) as string)).toBeNull();
  expect(views.views[0]?.state).toEqual({
    ...settings,
    search: "",
    viewType: "table",
    hiddenColumns: [],
    hideEmpty: false,
    cardFields: null,
    calendarField: null,
    calendarMode: "month",
    showArchived: false,
  });
  expect(params()).toEqual({ view: views.views[0]?.id });
  expect(screen.queryByRole("button", { name: copy.lists.views.saveChanges })).toBeNull();

  const name = await nameBox();
  fireEvent.change(name, { target: { value: "Labs" } });
  fireEvent.keyDown(name, { key: "Enter" });
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(selected()).toBe("Labs");

  fireEvent.click(tab(copy.lists.views.all));
  await waitFor(() => expect(titles()).toEqual(all));
  expect(headers()).toEqual([...builtIns, "Score"]);
  expect(bands()).toEqual([]);
  expect(box(copy.lists.search.label).value).toBe("");
  expect(params()).toEqual({});

  fireEvent.click(tab("Labs"));
  await waitFor(() => expect(titles()).toEqual(["Beta Labs", "Gamma Labs"]));
  expectSettingsShown();
  expect(screen.queryByRole("button", { name: copy.lists.views.saveChanges })).toBeNull();
});

test("a change to a view is kept in it the moment it is made and a search is not, with no Save or toast; New View makes another without the search", async () => {
  const mine = viewOf(1, "Mine", { sort: { field: type.titleField, direction: "asc" } });
  serveViews([mine]);
  await openTypeList(`view=${mine.id}`);
  await waitFor(() => expect(titles()).toEqual(all));
  expect(unsaved("Mine")).toBe(false);

  typeInto(copy.lists.search.label, "labs");
  await waitFor(() => expect(titles()).toEqual(labs));
  await pause();
  expect(views.views[0]?.state.sort.direction).toBe("asc");

  fireEvent.click(within(screen.getByRole("columnheader", { name: titleHeader })).getByRole("button", { name: titleHeader }));
  await waitFor(() => expect(titles()).toEqual(["Gamma Labs", "Delta Labs", "Beta Labs"]));

  await waitFor(() => expect(views.views[0]?.state).toMatchObject({ sort: { field: type.titleField, direction: "desc" }, search: "" }));
  await waitFor(() => expect(params()).toEqual({ view: mine.id, q: "labs" }));
  expect(unsaved("Mine")).toBe(false);
  expect(screen.queryByRole("button", { name: copy.lists.views.saveChanges })).toBeNull();
  expect(screen.queryByText(copy.changes.edited(copy.terms.view, "Mine"))).toBeNull();

  typeInto(copy.lists.search.label, "gamma");
  await waitFor(() => expect(titles()).toEqual(["Gamma Labs"]));
  fireEvent.click(screen.getByRole("button", { name: copy.lists.views.new }));

  await waitFor(() => expect(selected()).toBe(copy.lists.views.defaultName(1)));
  expect(views.views.map((view) => view.name)).toEqual(["Mine", copy.lists.views.defaultName(1)]);
  expect(views.views[1]?.state).toMatchObject({ sort: { field: type.titleField, direction: "desc" }, search: "" });
  expect((await nameBox()).value).toBe(copy.lists.views.defaultName(1));
});

test("a filter added to or removed from a view is kept with an Undo toast; Undo asks for that change back", async () => {
  const mine = viewOf(1, "Mine", { filters: [...settings.filters] });
  serveViews([mine]);
  await openTypeList(`view=${mine.id}`);
  await waitFor(() => expect(titles()).toEqual(scored));

  fireEvent.click(screen.getByRole("button", { name: copy.lists.filter.removeChip("Score") }));

  await waitFor(() => expect(views.views[0]?.state.filters).toEqual([]));
  const toast = toastOf(await screen.findByText(changeToast({ kind: "changed", thing: copy.terms.view }) as string));
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(api.fetch.mock.calls.map(([url]) => String(url))).toContain("/api/changes/view-change-1/undo"));
});

test("a change named in the address is shown but never written into the view, and a reload and Back from a record keep the view and the search", async () => {
  const mine = viewOf(1, "Mine");
  serveViews([mine]);
  const kept = structuredClone(mine.state);
  await openTypeList(`view=${mine.id}&sort=${json({ field: type.titleField, direction: "desc" })}`);
  await waitFor(() => expect(titles()).toEqual([...all].reverse()));
  expect(await screen.findByRole("button", { name: copy.lists.views.resetChanges })).toBeDefined();
  expect(unsaved("Mine")).toBe(true);
  typeInto(copy.lists.search.label, "beta");
  await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
  expect(views.views[0]?.state).toEqual(kept);

  cleanup();
  render(<App />);
  await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
  expect(selected()).toBe("Mine");
  expect(views.views[0]?.state).toEqual(kept);

  fireEvent.click(screen.getByRole("link", { name: "Beta Labs" }));
  await screen.findByRole("heading", { level: 1, name: "Beta Labs" });
  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));

  await screen.findByRole("heading", { level: 1, name: organizationsTitle });
  await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
  expect(selected()).toBe("Mine");
  expect(box(copy.lists.search.label).value).toBe("beta");
});

test("a switch takes the entry's place; a record opened from a view returns to it, and the nav opens the list at All", async () => {
  const mine = viewOf(1, "Mine", { filters: settings.filters });
  serveViews([mine]);
  await openTypeList(`view=${mine.id}`);
  await waitFor(() => expect(titles()).toEqual(scored));
  typeInto(copy.lists.search.label, "beta");
  await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
  const entries = window.history.length;

  fireEvent.click(tab(copy.lists.views.all));
  await waitFor(() => expect(titles()).toEqual(all));
  expect(selected()).toBe(copy.lists.views.all);
  expect(window.history.length).toBe(entries);

  fireEvent.click(tab("Mine"));
  await waitFor(() => expect(titles()).toEqual(scored));
  fireEvent.click(screen.getByRole("link", { name: "Gamma Labs" }));
  await screen.findByRole("heading", { level: 1, name: "Gamma Labs" });
  fireEvent.click(screen.getByRole("button", { name: copy.common.back }));
  await waitFor(() => expect(titles()).toEqual(scored));
  expect(selected()).toBe("Mine");

  fireEvent.click(within(screen.getByRole("group", { name: copy.app.nav.records })).getByRole("link", { name: organizationsTitle }));
  await waitFor(() => expect(titles()).toEqual(all));
  expect(selected()).toBe(copy.lists.views.all);
  expect(params()).toEqual({});
});

test("the list opens on the first tab; Make Default moves the current tab first with Undo and keeps it shown, All included", async () => {
  const allRow = testView(5, { name: copy.lists.views.all, entityType: "organizations", key: allViewKey });
  const mine = viewOf(1, "Mine", { filters: settings.filters });
  serveViews([allRow, mine]);
  const order = () => views.views.map((view) => view.name);
  const names = () => screen.getAllByRole("tab").map((one) => one.querySelector("[data-tab-name]")?.textContent);
  await openTypeList();
  expect(selected()).toBe(copy.lists.views.all);

  fireEvent.click(tab("Mine"));
  await waitFor(() => expect(titles()).toEqual(scored));
  fireEvent.click(within(await openMenu("Mine")).getByRole("menuitem", { name: copy.lists.views.makeDefault }));
  await waitFor(() => expect(order()).toEqual(["Mine", copy.lists.views.all]));
  expect(names()).toEqual(["Mine", copy.lists.views.all]);
  expect(selected()).toBe("Mine");
  const toast = toastOf(await screen.findByText(changeToast({ kind: "madeDefault", thing: copy.terms.view }) as string));
  fireEvent.click(within(toast).getByRole("button", { name: copy.common.undo }));
  await waitFor(() => expect(api.fetch.mock.calls.map(([url]) => String(url))).toContain("/api/changes/view-change-1/undo"));

  fireEvent.click(within(screen.getByRole("group", { name: copy.app.nav.records })).getByRole("link", { name: organizationsTitle }));
  await waitFor(() => expect(params()).toEqual({}));
  await waitFor(() => expect(titles()).toEqual(scored));
  expect(selected()).toBe("Mine");

  fireEvent.click(tab(copy.lists.views.all));
  await waitFor(() => expect(titles()).toEqual(all));
  expect(params()).toEqual({ view: allViewKey });
  fireEvent.click(within(await openMenu(copy.lists.views.all)).getByRole("menuitem", { name: copy.lists.views.makeDefault }));
  await waitFor(() => expect(order()).toEqual([copy.lists.views.all, "Mine"]));
  expect(selected()).toBe(copy.lists.views.all);
  expect(titles()).toEqual(all);
});

test("while the views load, the list waits for the view the URL names instead of showing All first", async () => {
  const mine = viewOf(1, "Mine", { filters: [{ field: score.id, type: "number", op: "between", from: 40, to: 60 }] });
  serveViews([mine]);
  const held = hold();
  const served = fetchViews;
  fetchViews = async (url, init) => {
    if (url.startsWith("/api/views")) await held.promise;
    return served(url, init);
  };
  await openAddress(`/organizations?view=${mine.id}`);
  await screen.findByRole("heading", { level: 1, name: organizationsTitle });
  await waitFor(() => expect(api.fetch).toHaveBeenCalledWith(expect.stringMatching(/^\/api\/entities\/organizations/), expect.anything()));
  await pause();

  expect(screen.queryByRole("link", { name: "Alpha Works" })).toBeNull();
  expect(selected()).toBeUndefined();
  expect(screen.queryByText(countOf(4, type.labels.sentence))).toBeNull();
  const drawn = new Set<string>();
  const observer = new MutationObserver((changes) => {
    for (const change of changes)
      for (const node of change.addedNodes) if (node instanceof Element) for (const link of [node, ...node.querySelectorAll("a")]) if (link.matches("tr a")) drawn.add(link.textContent ?? "");
  });
  observer.observe(document.body, { childList: true, subtree: true });

  act(held.release);

  await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
  observer.disconnect();
  expect([...drawn]).toEqual(["Beta Labs"]);
  expect(selected()).toBe("Mine");
});

test("when the views fail to load, the list still shows and searches, and the tabs say so", async () => {
  const served = fetchViews;
  fetchViews = async (url, init) => (url.startsWith("/api/views") ? Response.json({ message: copy.common.unexpectedError }, { status: 400 }) : served(url, init));
  await openAddress(`/organizations?view=${json(testId(801))}`);

  await waitFor(() => expect(titles()).toEqual(all));
  expect(within(await screen.findByRole("alert")).getByRole("button", { name: copy.common.retry })).toBeDefined();
  expect(screen.queryByRole("button", { name: copy.lists.views.saveAs })).toBeNull();
  typeInto(copy.lists.search.label, "gamma");
  await waitFor(() => expect(titles()).toEqual(["Gamma Labs"]));
});

test("on All, a views load that fails and is still retrying shows the rows at once", async () => {
  const served = fetchViews;
  let failed = false;
  fetchViews = async (url, init) => {
    if (!url.startsWith("/api/views")) return served(url, init);
    if (failed) return new Promise<Response>(() => {});
    failed = true;
    return Response.json({ message: copy.common.unexpectedError }, { status: 503 });
  };
  await openTypeList("");

  await waitFor(() => expect(titles()).toEqual(all));
});

const spoken = { ignore: "[aria-hidden=true], [aria-hidden=true] *, script, style" };

test("a change that could not be kept or a failed delete says why once", async () => {
  const mine = viewOf(1, "Mine");
  serveViews([mine]);
  const served = fetchViews;
  fetchViews = async (url, init) => (url.startsWith("/api/views/") && init?.method !== undefined ? Response.json({ message: `Refused ${init.method}.` }, { status: 409 }) : served(url, init));
  const sort = { field: type.titleField, direction: "desc" };
  await openTypeList(`view=${mine.id}&q=beta`);
  await waitFor(() => expect(titles()).toEqual(["Beta Labs"]));
  fireEvent.click(within(screen.getByRole("columnheader", { name: titleHeader })).getByRole("button", { name: titleHeader }));

  await screen.findByText(/Refused PATCH\./, spoken);
  await pause();
  expect(screen.getAllByText(/Refused PATCH/, spoken)).toHaveLength(1);
  expect(params()).toEqual({ view: mine.id, q: "beta", sort: JSON.stringify(sort) });
  expect(unsaved("Mine")).toBe(true);
  expect(screen.getByRole("button", { name: copy.lists.views.saveChanges })).toBeDefined();

  fireEvent.click(within(await openMenu("Mine")).getByRole("menuitem", { name: copy.lists.views.delete }));
  await screen.findByText(/Refused DELETE\./, spoken);
  await pause();
  expect(screen.getAllByText(/Refused DELETE\./, spoken)).toHaveLength(1);
  expect(selected()).toBe("Mine");
});

test("a view deleted while its change is being kept says nothing of the change it could not keep", async () => {
  const mine = viewOf(1, "Mine");
  serveViews([mine]);
  const served = fetchViews;
  let answer = () => {};
  fetchViews = async (url, init) => {
    if (url === `/api/views/${mine.id}` && init?.method === "PATCH") {
      await new Promise<void>((resolve) => {
        answer = resolve;
      });
      return Response.json({ message: "No such view." }, { status: 404 });
    }
    return served(url, init);
  };
  await openTypeList(`view=${mine.id}`);
  await waitFor(() => expect(titles()).toEqual(all));

  fireEvent.click(within(screen.getByRole("columnheader", { name: titleHeader })).getByRole("button", { name: titleHeader }));
  await waitFor(() => expect(titles()).toEqual([...all].reverse()));
  fireEvent.click(within(await openMenu("Mine")).getByRole("menuitem", { name: copy.lists.views.delete }));
  await waitFor(() => expect(screen.queryByRole("tab", { name: "Mine" })).toBeNull());
  await act(async () => answer());
  await pause();

  expect(screen.queryByText(/No such view\./, spoken)).toBeNull();
});

test.each(["/organizations", "/organizations?type=kanban"])("with the server unreachable, %s says so once, in the list, not again in the views bar", async (path) => {
  const served = globalThis.fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => (url.startsWith("/api/settings") ? served(url, init) : Promise.resolve(new Response("", { status: 502 }))));
  await openAddress(path);

  const main = await screen.findByRole("main");
  await within(main).findByRole("button", { name: copy.common.retry });
  expect(within(main).getAllByRole("alert")).toHaveLength(1);
  expect(within(main).getAllByRole("button", { name: copy.common.retry })).toHaveLength(1);
});

const touch = { pointerId: 1, pointerType: "touch", isPrimary: true, button: 0, clientY: 300 };

function swipe(on: Element, from: number, to: number, dy = 0) {
  fireEvent.pointerDown(on, { ...touch, clientX: from });
  fireEvent.pointerMove(window, { ...touch, clientX: (from + to) / 2, clientY: touch.clientY + dy / 2 });
  fireEvent.pointerUp(window, { ...touch, clientX: to, clientY: touch.clientY + dy });
}

const shownRows = () => screen.getAllByRole("link", { name: /Works|Labs/ }).map((link) => link.textContent);

test("on a phone a sideways swipe on the rows moves to the next or previous view in tab order, and an upward drag does not", async () => {
  vi.stubGlobal("innerWidth", 390);
  onTestFinished(() => {
    vi.unstubAllGlobals();
  });
  const mine = viewOf(1, "Mine", { filters: settings.filters });
  serveViews([mine]);
  await openTypeList();
  expect(selected()).toBe(copy.lists.views.all);

  swipe(screen.getByRole("link", { name: "Alpha Works" }), 300, 150);
  await waitFor(() => expect(selected()).toBe("Mine"));
  await waitFor(() => expect(shownRows()).toEqual(scored));

  swipe(screen.getByRole("link", { name: "Beta Labs" }), 200, 190, -200);
  await pause();
  expect(selected()).toBe("Mine");

  swipe(screen.getByRole("link", { name: "Beta Labs" }), 300, 150);
  await pause();
  expect(selected()).toBe("Mine");

  swipe(screen.getByRole("link", { name: "Beta Labs" }), 150, 300);
  await waitFor(() => expect(selected()).toBe(copy.lists.views.all));
});
