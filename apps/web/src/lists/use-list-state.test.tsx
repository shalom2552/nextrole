import { type ListFilter, listFieldsOf, organizationType, resolveEntityType } from "@jobtracker/shared";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, RouterProvider } from "@tanstack/react-router";
import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";
import type { ListData } from "./use-list-data";
import { type ListStateHandle, useListState } from "./use-list-state";

const handle: { current: ListStateHandle | null } = { current: null };
const loaded: { current: ListData | undefined } = { current: undefined };

afterEach(() => {
  vi.restoreAllMocks();
  handle.current = null;
  loaded.current = undefined;
});

function List() {
  handle.current = useListState(organizationType, loaded.current);
  return <p>list</p>;
}

const sortParam = (field: string, direction: string) => encodeURIComponent(JSON.stringify({ field, direction }));

function renderList(url: string) {
  const root = createRootRoute();
  const list = createRoute({ getParentRoute: () => root, path: "/organizations", component: List });
  const history = createMemoryHistory({ initialEntries: [url] });
  const router = createRouter({ routeTree: root.addChildren([list]), history, scrollToTopSelectors: ["window"] });
  render(<RouterProvider router={router} />);
  return { router, history };
}

const stateOf = () => handle.current?.state;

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

  await act(() => handle.current?.change({ search: "beta" }));
  expect(router.state.location.search).toEqual({ q: "beta" });
});

test("changes sent before the URL catches up each build on the one before", async () => {
  const { router } = renderList("/organizations");
  await screen.findByText("list");
  const change = handle.current?.change;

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

  await act(() => handle.current?.change({ sort: { field: "location", direction: "desc" } }));
  expect(router.state.location.pathname).toBe("/organizations");
  expect(router.state.location.search).toEqual({ q: "acme", sort: { field: "location", direction: "desc" } });
  expect(stateOf()?.sort).toEqual({ field: "location", direction: "desc" });
  expect(history.length).toBe(entries);
  expect(scrollTo).not.toHaveBeenCalled();

  await act(() => handle.current?.change({ search: "", sort: { direction: "asc", field: "name" } }));
  expect(router.state.location.search).toEqual({});
});

const employer = "00000000-0000-4000-8000-000000000001";
const resolved = resolveEntityType(organizationType, []);
const listData: ListData = {
  type: resolved,
  fields: listFieldsOf(resolved),
  records: [],
  context: { options: () => [{ id: employer, name: "Employer", position: 0, color: "gray", extras: {} }] },
};

// A filter on a field since deleted: dropped as the state is read, kept in the URL so undoing the delete brings it back.
const stale: ListFilter = { field: "deleted-field", type: "checkbox", checked: true };
const live: ListFilter = { field: "kind", type: "options", ids: [employer] };
const filtersParam = (filters: ListFilter[]) => encodeURIComponent(JSON.stringify(filters));

test("changing one setting never rewrites another's param, stale parts included", async () => {
  loaded.current = listData;
  const { router } = renderList(`/organizations?filters=${filtersParam([stale, live])}&group=deleted-field`);
  await screen.findByText("list");
  expect(stateOf()).toMatchObject({ filters: [live], group: null });

  await act(() => handle.current?.change(({ sort }) => ({ sort: { ...sort, direction: "desc" } })));
  expect(router.state.location.search).toEqual({ filters: [stale, live], group: "deleted-field", sort: { field: "name", direction: "desc" } });
});

test("editing the filters writes out only the live ones, and leaves a stale group alone", async () => {
  loaded.current = listData;
  const { router } = renderList(`/organizations?filters=${filtersParam([stale, live])}&group=deleted-field`);
  await screen.findByText("list");
  const added: ListFilter = { field: "location", type: "options", ids: [employer] };

  await act(() => handle.current?.change(({ filters }) => ({ filters: [...filters, added] })));
  expect(router.state.location.search).toEqual({ filters: [live, added], group: "deleted-field" });
});
