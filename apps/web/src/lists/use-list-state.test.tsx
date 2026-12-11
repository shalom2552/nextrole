import { defaultListState, type ListFilter, organizationType } from "@nextrole/shared";
import { createBrowserHistory } from "@tanstack/react-router";
import { act, cleanup, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, onTestFinished, test, vi } from "vitest";
import { ApiError } from "../api/client";
import { createQueryClient } from "../api/query-client";
import { fakeViewsApi, testView } from "../views/fake-api";
import {
  applicationData,
  employer,
  filtersParam,
  json,
  list,
  listData,
  live,
  loaded,
  near,
  noRoute,
  offers,
  openPipeline,
  openView,
  other,
  pipeline,
  pipelineState,
  renderList,
  resetHarness,
  serveViews,
  sortParam,
  stale,
  stateOf,
  views,
  viewsApi,
  viewsIn,
} from "./list-state-fixtures";

beforeEach(() => serveViews([]));

afterEach(resetHarness);

test("q and sort in the URL override the default state", async () => {
  renderList(`/organizations?q=acme&sort=${sortParam("location", "desc")}`);
  await screen.findByText("list");

  expect(stateOf()).toMatchObject({ search: "acme", sort: { field: "location", direction: "desc" }, filters: [], group: null });
});

test("a search that reads as a number is still a search", async () => {
  renderList("/organizations?q=42");
  await screen.findByText("list");

  expect(stateOf()?.search).toBe("42");
});

test("a bad param reads as the default, and the next change drops it from the URL", async () => {
  const { router } = renderList(`/organizations?q=acme&sort=${sortParam("name", "sideways")}`);
  await screen.findByText("list");

  expect(stateOf()).toMatchObject({ search: "acme", sort: { field: "name", direction: "asc" } });

  await act(() => list().change({ search: "beta" }));
  expect(router.state.location.search).toEqual({ q: "beta" });
});

test("changes sent before the URL catches up each build on the one before", async () => {
  const { router } = renderList("/organizations");
  await screen.findByText("list");
  const change = list().change;

  await act(() => {
    change?.(({ sort }) => ({ sort: { ...sort, field: "location" } }));
    change?.(({ sort }) => ({ sort: { ...sort, direction: "desc" } }));
  });
  expect(router.state.location.search).toEqual({ sort: { field: "location", direction: "desc" } });
});

test("change replaces the URL without scrolling, and a value equal to the default leaves it", async () => {
  const { router, history } = renderList("/organizations?q=acme");
  await screen.findByText("list");
  const scrollTo = vi.spyOn(window, "scrollTo");
  const entries = history.length;

  await act(() => list().change({ sort: { field: "location", direction: "desc" } }));
  expect(router.state.location.pathname).toBe("/organizations");
  expect(router.state.location.search).toEqual({ q: "acme", sort: { field: "location", direction: "desc" } });
  expect(stateOf()?.sort).toEqual({ field: "location", direction: "desc" });
  expect(history.length).toBe(entries);
  expect(scrollTo).not.toHaveBeenCalled();

  await act(() => list().change({ search: "", sort: { direction: "asc", field: "name" } }));
  expect(router.state.location.search).toEqual({});
});

test("Show Archived goes to the URL as archived, reads back from it, and off leaves it", async () => {
  const { router } = renderList("/organizations");
  await screen.findByText("list");
  expect(stateOf()?.showArchived).toBe(false);

  await act(() => list().change({ showArchived: true }));
  expect(router.state.location.search).toEqual({ archived: true });
  expect(stateOf()?.showArchived).toBe(true);

  await act(() => list().change({ showArchived: false }));
  expect(router.state.location.search).toEqual({});
});

test("Show Archived on a fixed view is kept in the URL as an unsaved change", async () => {
  loaded.current = applicationData;
  const { router } = await openPipeline("", [pipeline]);

  await act(() => list().change({ showArchived: true }));
  expect(router.state.location.search).toEqual({ archived: true });
  expect(stateOf()?.showArchived).toBe(true);
  expect(list().dirty).toBe(true);
  expect([list().storable, list().loose]).toEqual([true, false]);
});

test("changing one setting never rewrites another's param, stale parts included", async () => {
  loaded.current = listData;
  const { router } = renderList(`/organizations?filters=${filtersParam([stale, live])}&group=deleted-field`);
  await screen.findByText("list");
  expect(stateOf()).toMatchObject({ filters: [live], group: null });

  await act(() => list().change(({ sort }) => ({ sort: { ...sort, direction: "desc" } })));
  expect(router.state.location.search).toEqual({ filters: [stale, live], group: "deleted-field", sort: { field: "name", direction: "desc" } });
});

test("editing the filters writes out only the live ones, and leaves a stale group alone", async () => {
  loaded.current = listData;
  const { router } = renderList(`/organizations?filters=${filtersParam([stale, live])}&group=deleted-field`);
  await screen.findByText("list");
  const added: ListFilter = { field: "location", type: "options", ids: [employer] };

  await act(() => list().change(({ filters }) => ({ filters: [...filters, added] })));
  expect(router.state.location.search).toEqual({ filters: [live, added], group: "deleted-field" });
});

test("the URL drops an unreadable filter alone, and a second filter on one field", async () => {
  const unreadable = { field: "size", type: "number", op: "gt", value: "big" };
  const again: ListFilter = { field: "kind", type: "checkbox", checked: true };
  renderList(`/organizations?filters=${filtersParam([unreadable, live, again])}&cols=${json(["kind", 3, "location"])}`);
  await screen.findByText("list");

  expect(stateOf()).toMatchObject({ filters: [live], columns: ["kind", "location"] });
});

test("the URL's view gives the state, a param overrides it, and the overridden list has unsaved changes that only a change made here may keep", async () => {
  loaded.current = listData;
  await openView(near, "&q=beta&group=kind");

  expect(list().viewQuery.data?.id).toBe(near.id);
  expect(stateOf()).toEqual({ ...near.state, search: "beta", group: "kind" });
  expect(list().dirty).toBe(true);
  expect([list().storable, list().loose]).toEqual([false, true]);

  await act(() => list().change({ group: "kind" }));
  expect([list().storable, list().loose]).toEqual([true, false]);
});

test("an override equal to the view's value is not an unsaved change", async () => {
  loaded.current = listData;
  await openView(near, `&q=acme&sort=${sortParam("location", "desc")}`);

  expect(list().dirty).toBe(false);
});

test("change drops a param equal to the view's value, and writes one equal to the default", async () => {
  loaded.current = listData;
  const { router } = await openView(near);

  await act(() => list().change({ sort: defaultListState(organizationType).sort }));
  expect(router.state.location.search).toEqual({ view: near.id, sort: { field: "name", direction: "asc" } });
  expect(list().dirty).toBe(true);

  await act(() => list().change({ sort: { field: "location", direction: "desc" } }));
  expect(router.state.location.search).toEqual({ view: near.id });
  expect(list().dirty).toBe(false);
});

test("a stale filter, in the view or in the URL, is no unsaved change", async () => {
  loaded.current = listData;
  const staleView = testView(3, { name: "Stale", entityType: "organizations", state: { ...near.state, filters: [stale, live] } });
  const { router } = await openView(staleView, "", [staleView]);
  expect(stateOf()?.filters).toEqual([live]);
  expect(list().dirty).toBe(false);

  await act(() => list().change({ group: "kind" }));
  await act(() => list().change({ group: null, filters: [live] }));
  expect(router.state.location.search).toEqual({ view: staleView.id });
  expect(list().dirty).toBe(false);
});

test("a stale filter in the URL over a view is no unsaved change", async () => {
  loaded.current = listData;
  await openView(near, `&filters=${filtersParam([stale, live])}`);

  expect(list().dirty).toBe(false);
});

test("no unsaved changes are reported before the fields are in to judge them", async () => {
  await openView(near, `&filters=${filtersParam([stale, live])}`);

  expect(list().dirty).toBe(false);
});

test("on All, a search is no unsaved change and another change from the default is", async () => {
  loaded.current = listData;
  renderList("/organizations?q=acme");
  await screen.findByText("list");
  await viewsIn();

  expect(list().viewQuery.data).toBeNull();
  expect(list().dirty).toBe(false);
  await act(() => list().change({ group: "kind" }));
  expect(list().dirty).toBe(true);
});

test("a change to sort on a view leaves a stale filters or group param as it was", async () => {
  loaded.current = listData;
  const { router } = await openView(near, `&filters=${filtersParam([stale, live])}&group=deleted-field`);

  await act(() => list().change({ sort: defaultListState(organizationType).sort }));
  expect(router.state.location.search).toEqual({
    view: near.id,
    filters: [stale, live],
    group: "deleted-field",
    sort: { field: "name", direction: "asc" },
  });
});

test("switching shows exactly the view and drops every override, in place of the entry", async () => {
  loaded.current = listData;
  const { router, history } = await openView(near, `&q=beta&group=kind`);
  const entries = history.length;

  await act(() => list().show(other.id));
  expect(router.state.location.search).toEqual({ view: other.id });
  expect(stateOf()).toEqual(other.state);
  expect(list().dirty).toBe(false);

  await act(() => list().show(null));
  expect(router.state.location.search).toEqual({});
  expect(stateOf()).toEqual(defaultListState(organizationType));
  expect(history.length).toBe(entries);
});

test("switching views scrolls back to the top, since the rows are another set", async () => {
  loaded.current = listData;
  await openView(near);
  const scrollTo = vi.spyOn(window, "scrollTo");

  await act(() => list().show(other.id));
  expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
});

test("deleting the current view shows All from the top, and deleting another view leaves the scroll", async () => {
  loaded.current = listData;
  const { router } = await openView(near, "&q=beta");
  const scrollTo = vi.spyOn(window, "scrollTo");

  await act(() => list().forget(other.id));
  expect(router.state.location.search).toEqual({ view: near.id, q: "beta" });
  expect(scrollTo).not.toHaveBeenCalled();

  await act(() => list().forget(near.id));
  expect(router.state.location.search).toEqual({});
  expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
});

test("reset drops the overrides and keeps the view and the search", async () => {
  loaded.current = listData;
  const { router } = await openView(near, `&q=beta&group=kind`);

  await act(() => list().reset());
  expect(router.state.location.search).toEqual({ view: near.id, q: "beta" });
  expect(stateOf()).toEqual({ ...near.state, search: "beta" });
});

test("an unknown view id reads as All, its overrides too, and the next change drops it", async () => {
  loaded.current = listData;
  serveViews([near]);
  const { router } = renderList(`/organizations?view=${other.id}&q=acme`);
  await screen.findByText("list");
  await viewsIn();

  expect(list().viewQuery).toMatchObject({ data: null, error: null });
  expect(stateOf()).toEqual(defaultListState(organizationType));
  expect(list().dirty).toBe(false);

  await act(() => list().change({ group: "kind" }));
  expect(router.state.location.search).toEqual({ group: "kind" });
});

test("while the views load, the list waits for the view the URL names and reports no unsaved changes", async () => {
  loaded.current = listData;
  let answer: () => void = () => {};
  const served = fakeViewsApi([near], noRoute).fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => new Promise<Response>((done) => (answer = () => void served(url, init).then(done))));
  renderList(`/organizations?view=${near.id}&group=kind`);
  await screen.findByText("list");

  expect(list().viewQuery.data).toBeUndefined();
  expect(list().dirty).toBe(false);

  await act(async () => answer());
  await waitFor(() => expect(list().viewQuery.data?.id).toBe(near.id));
  expect(stateOf()).toEqual({ ...near.state, group: "kind" });
  expect(list().dirty).toBe(true);
});

test("on All the list waits for the views, since All keeps its own look", async () => {
  vi.stubGlobal("fetch", () => new Promise<Response>(() => {}));
  renderList("/organizations?q=acme");
  await screen.findByText("list");

  expect(list().viewQuery.data).toBeUndefined();
  expect(stateOf()?.search).toBe("acme");
});

const allLook = { ...defaultListState(organizationType), sort: { field: "location", direction: "desc" as const }, group: "kind" };
const allRow = testView(7, { name: "All", entityType: "organizations", key: "all", state: { ...allLook, filters: [live], showArchived: true } });

test("All opens with its saved look but never its saved filters or archived switch", async () => {
  loaded.current = listData;
  serveViews([allRow]);
  renderList("/organizations");
  await screen.findByText("list");
  await viewsIn();

  expect(stateOf()).toMatchObject({ sort: allLook.sort, group: "kind", filters: [], showArchived: false });
  expect(list().viewQuery.data?.id).toBe(allRow.id);
  expect(list().dirty).toBe(false);
  expect(list().storable).toBe(false);
  expect(list().loose).toBe(false);
});

test("on All a look change can be stored into All and a filter cannot, so it stays loose", async () => {
  loaded.current = listData;
  serveViews([allRow]);
  const { router } = renderList("/organizations");
  await screen.findByText("list");
  await viewsIn();

  await act(() => list().change({ filters: [live] }));
  expect([list().storable, list().loose]).toEqual([false, true]);
  await act(() => list().change({ hideEmpty: true }));
  expect([list().storable, list().loose]).toEqual([true, true]);

  await act(() => views().save());
  await waitFor(() => expect(list().storable).toBe(false));
  expect(list().loose).toBe(true);
  expect(viewsApi().views.find(({ id }) => id === allRow.id)?.state).toMatchObject({ ...allLook, hideEmpty: true, filters: [], showArchived: false });
  expect(router.state.location.search).toEqual({ filters: [live] });
});

test("views that fail to load fail the list that names one", async () => {
  vi.stubGlobal("fetch", async () => Response.json({ message: "Gone wrong." }, { status: 500 }));
  renderList(`/organizations?view=${near.id}`);
  await screen.findByText("list");

  await waitFor(() => expect(list().viewQuery.error).toBeInstanceOf(ApiError));
  expect(list().viewQuery.data).toBeUndefined();
});

test("a search over a view is no unsaved change, and the URL keeps what was typed", async () => {
  loaded.current = listData;
  const { router } = await openView(near);

  await act(() => list().change({ search: "acme " }));
  expect(router.state.location.search).toEqual({ view: near.id, q: "acme " });
  expect(stateOf()?.search).toBe("acme ");
  expect(list().dirty).toBe(false);
});

test("on All, a search of only spaces is no unsaved change", async () => {
  loaded.current = listData;
  renderList("/organizations?q=%20%20");
  await screen.findByText("list");

  expect(stateOf()?.search).toBe("  ");
  expect(list().dirty).toBe(false);
});

test("a view of another record type in the URL reads as All", async () => {
  loaded.current = listData;
  const people = testView(5, { name: "People" });
  serveViews([near, people]);
  renderList(`/organizations?view=${people.id}&q=acme`);
  await screen.findByText("list");
  await viewsIn();

  expect(list().viewQuery).toMatchObject({ data: null, error: null });
  expect(stateOf()).toEqual(defaultListState(organizationType));
  expect(list().dirty).toBe(false);
});

test("a fixed view is found by its key, and the list shows it", async () => {
  loaded.current = applicationData;
  const tracked = testView(7, { name: "Tracked", entityType: "applications" });
  const { router } = await openPipeline("", [tracked, pipeline]);

  expect(list().viewQuery.data?.id).toBe(pipeline.id);
  expect(list().current).toBe(pipeline.id);
  expect(stateOf()).toEqual(pipelineState);
  expect(list().dirty).toBe(false);
  expect(router.state.location.search).toEqual({});
});

test("a fixed view takes its type and group from the built-in definition and its search from the URL alone, not from its row", async () => {
  loaded.current = applicationData;
  const sort = { field: "role", direction: "asc" } as const;
  const stored = { ...pipeline, state: { ...pipelineState, viewType: "table" as const, group: null, sort, search: "old" } };
  await openPipeline("", [stored]);

  expect(stateOf()).toEqual({ ...pipelineState, sort });
  expect(list().dirty).toBe(false);
});

test("while the views load, a fixed view waits and reports no unsaved changes", async () => {
  loaded.current = applicationData;
  let answer: () => void = () => {};
  const served = fakeViewsApi([pipeline], noRoute).fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => new Promise<Response>((done) => (answer = () => void served(url, init).then(done))));
  renderList(`/pipeline?sort=${sortParam("role", "asc")}`);
  await screen.findByText("list");

  expect(list().viewQuery.data).toBeUndefined();
  expect(list().dirty).toBe(false);

  await act(async () => answer());
  await waitFor(() => expect(list().viewQuery.data?.id).toBe(pipeline.id));
  expect(stateOf()).toEqual({ ...pipelineState, sort: { field: "role", direction: "asc" } });
  expect(list().dirty).toBe(true);
});

test("filters and sort over a fixed view are unsaved changes, and a search is not", async () => {
  loaded.current = applicationData;
  await openPipeline(`?filters=${filtersParam([offers])}`);
  expect(stateOf()?.filters).toEqual([offers]);
  expect(list().dirty).toBe(true);

  await act(() => list().reset());
  expect(list().dirty).toBe(false);
  await act(() => list().change({ sort: { field: "role", direction: "asc" } }));
  expect(list().dirty).toBe(true);

  await act(() => list().reset());
  await act(() => list().change({ search: "acme" }));
  expect(stateOf()?.search).toBe("acme");
  expect(list().dirty).toBe(false);
});

test("a type, group, columns or view in the URL is ignored on a fixed view", async () => {
  loaded.current = applicationData;
  const tracked = testView(7, { name: "Tracked", entityType: "applications" });
  await openPipeline(`?type=table&group=role&cols=${json(["role"])}&view=${tracked.id}`, [tracked, pipeline]);

  expect(list().viewQuery.data?.id).toBe(pipeline.id);
  expect(stateOf()).toEqual(pipelineState);
  expect(list().dirty).toBe(false);
});

test("a change on a fixed view leaves its type and group alone and drops them from the URL", async () => {
  loaded.current = applicationData;
  const { router } = await openPipeline("?type=table&group=role");

  await act(() => list().change({ viewType: "table", group: null, search: "acme" }));
  expect(router.state.location.search).toEqual({ q: "acme" });
  expect(stateOf()).toEqual({ ...pipelineState, search: "acme" });
});

test("reset on a fixed view drops the overrides, keeps the search and adds no view to the URL", async () => {
  loaded.current = applicationData;
  const { router } = await openPipeline(`?q=beta&sort=${sortParam("role", "asc")}`);

  await act(() => list().reset());
  expect(router.state.location.search).toEqual({ q: "beta" });
  expect(stateOf()).toEqual({ ...pipelineState, search: "beta" });
  expect(list().dirty).toBe(false);
});

test("on a list page, a built-in view in the URL reads as All", async () => {
  loaded.current = listData;
  const builtIn = testView(8, { name: "Built in", entityType: "organizations", key: "built-in", state: near.state });
  serveViews([builtIn, near]);
  renderList(`/organizations?view=${builtIn.id}`);
  await screen.findByText("list");
  await viewsIn();

  expect(list().viewQuery).toMatchObject({ data: null, error: null });
  expect(stateOf()).toEqual(defaultListState(organizationType));
});

function typingClock() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
}

afterEach(() => vi.useRealTimers());

test("typed search shows in the state at once, and reaches the URL once, after a pause", async () => {
  const { router, history } = renderList("/organizations");
  await screen.findByText("list");
  typingClock();
  const replaces = vi.spyOn(history, "replace");

  for (const text of ["a", "ac", "acm"]) act(() => list().typeSearch(text));
  expect(stateOf()?.search).toBe("acm");
  expect(router.state.location.search).toEqual({});

  await act(async () => vi.advanceTimersByTime(199));
  expect(router.state.location.search).toEqual({});
  await act(async () => vi.advanceTimersByTime(1));
  vi.useRealTimers();
  await waitFor(() => expect(router.state.location.search).toEqual({ q: "acm" }));
  expect(replaces).toHaveBeenCalledTimes(1);
  expect(stateOf()?.search).toBe("acm");
});

test("settling writes a typed search at once, and the pause then writes nothing more", async () => {
  const { router, history } = renderList("/organizations");
  await screen.findByText("list");
  typingClock();
  const replaces = vi.spyOn(history, "replace");

  act(() => list().typeSearch("beta"));
  await act(async () => list().settleSearch());
  await act(async () => vi.advanceTimersByTime(1000));
  vi.useRealTimers();
  await waitFor(() => expect(router.state.location.search).toEqual({ q: "beta" }));
  expect(replaces).toHaveBeenCalledTimes(1);
});

test("a change made during the pause carries the typed search with it", async () => {
  const { router } = renderList("/organizations");
  await screen.findByText("list");
  typingClock();

  act(() => list().typeSearch("beta"));
  await act(() => list().change({ sort: { field: "location", direction: "desc" } }));
  expect(router.state.location.search).toEqual({ q: "beta", sort: { field: "location", direction: "desc" } });
  expect(stateOf()).toMatchObject({ search: "beta", sort: { field: "location", direction: "desc" } });
});

test("a typed search over a view is no unsaved change", async () => {
  loaded.current = listData;
  const { router } = await openView(near, "");
  typingClock();

  act(() => list().typeSearch("zzz"));
  expect(stateOf()?.search).toBe("zzz");
  expect(list().dirty).toBe(false);
  expect(router.state.location.search).toEqual({ view: near.id });
});

test("switching views during the pause drops the typed search", async () => {
  loaded.current = listData;
  const { router } = await openView(near, "");
  typingClock();

  act(() => list().typeSearch("zzz"));
  await act(() => list().show(other.id));
  await act(async () => vi.advanceTimersByTime(1000));
  vi.useRealTimers();
  await waitFor(() => expect(router.state.location.search).toEqual({ view: other.id }));
  expect(stateOf()).toEqual(other.state);
});

test("leaving during the pause keeps the typed search in the list's entry, and writes nothing to the next page", async () => {
  const { router, history } = renderList("/organizations");
  await screen.findByText("list");

  act(() => list().typeSearch("beta"));
  await act(() => router.navigate({ to: "/pipeline" }));
  await act(() => new Promise((done) => setTimeout(done, 400)));
  expect(router.state.location.pathname).toBe("/pipeline");
  expect(router.state.location.search).toEqual({});

  act(() => history.back());
  expect(history.location.href).toBe("/organizations?q=beta");
});

test("a list taken down during the pause writes the typed search first", async () => {
  const { router } = renderList("/organizations");
  await screen.findByText("list");
  typingClock();

  act(() => list().typeSearch("beta"));
  cleanup();
  expect(router.history.location.search).toBe("?q=beta");
});

function renderInBrowser(url: string) {
  window.history.replaceState(null, "", url);
  const history = createBrowserHistory();
  onTestFinished(() => {
    history.destroy();
    window.history.replaceState(null, "", "/");
  });
  return renderList(url, createQueryClient(), history);
}

test("Back during the pause keeps the typed search in the list's entry for Forward, and writes nothing to the page Back shows", async () => {
  const { router, history } = renderInBrowser("/pipeline");
  await screen.findByText("list");
  await act(() => router.navigate({ to: "/organizations" }));

  act(() => list().typeSearch("beta"));
  await act(async () => history.back());
  await waitFor(() => expect(router.state.location.pathname).toBe("/pipeline"));
  await act(() => new Promise((done) => setTimeout(done, 300)));
  expect(router.state.location.search).toEqual({});

  await act(async () => history.forward());
  await waitFor(() => expect(router.state.location.search).toEqual({ q: "beta" }));
  expect(stateOf()?.search).toBe("beta");
});

test("Back during the pause to another entry of the same list leaves that entry's search alone", async () => {
  const { router, history } = renderInBrowser("/organizations");
  await screen.findByText("list");
  const sort = { field: "location", direction: "desc" };
  await act(() => router.navigate({ to: "/organizations", search: { sort } }));

  act(() => list().typeSearch("beta"));
  await act(async () => history.back());
  await waitFor(() => expect(router.state.location.search).toEqual({}));
  await act(() => new Promise((done) => setTimeout(done, 300)));
  expect(router.state.location.search).toEqual({});
  expect(stateOf()?.search).toBe("");

  await act(async () => history.forward());
  await waitFor(() => expect(router.state.location.search).toEqual({ q: "beta", sort }));
});
