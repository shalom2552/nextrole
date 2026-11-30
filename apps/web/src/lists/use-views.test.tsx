import { copy, defaultListState, organizationType, type SavedView } from "@nextrole/shared";
import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApiError } from "../api/client";
import { testView } from "../views/fake-api";
import {
  applicationData,
  failure,
  filtersParam,
  list,
  listData,
  live,
  loaded,
  near,
  offer,
  offers,
  openPipeline,
  openView,
  other,
  pipeline,
  pipelineState,
  renderList,
  resetHarness,
  serveViews,
  stale,
  sortParam,
  stateOf,
  views,
  viewsApi,
  viewsIn,
} from "./list-state-fixtures";

beforeEach(() => serveViews([]));

afterEach(resetHarness);

test("save writes the live state but not the search into the view, and leaves only its id and the search in the URL", async () => {
  loaded.current = listData;
  const { router } = await openView(near, `&q=beta&group=kind`);

  await act(() => views().save());

  const saved = { ...near.state, group: "kind" };
  expect(viewsApi().views.find(({ id }) => id === near.id)?.state).toEqual(saved);
  expect(router.state.location.search).toEqual({ view: near.id, q: "beta" });
  expect(stateOf()).toEqual({ ...saved, search: "beta" });
  expect(list().dirty).toBe(false);
});

test("save keeps stale parts in the view, so undoing a field's delete brings them back", async () => {
  loaded.current = listData;
  await openView(near, `&filters=${filtersParam([stale, live])}&q=beta`);

  await act(() => views().save());

  expect(viewsApi().views.find(({ id }) => id === near.id)?.state.filters).toEqual([stale, live]);
});

test("a setting changed while the save is out stays as a change", async () => {
  loaded.current = listData;
  const { router } = await openView(near, "&q=beta");
  let answer: () => void = () => {};
  const served = viewsApi().fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    init?.method === "PATCH" ? new Promise<Response>((done) => (answer = () => void served(url, init).then(done))) : served(url, init),
  );

  let saving: Promise<void> = Promise.resolve();
  act(() => {
    saving = views().save();
  });
  await act(() => list().change({ group: "kind" }));
  await act(async () => {
    answer();
    await saving;
  });

  expect(router.state.location.search).toEqual({ view: near.id, q: "beta", group: "kind" });
  expect(list().dirty).toBe(true);
});

test("save as new names it the lowest free View N of the type, selects it and keeps the list as it was", async () => {
  loaded.current = listData;
  const taken = [copy.lists.views.defaultName(1), copy.lists.views.defaultName(3).toLowerCase()].map((name, index) => testView(10 + index, { name, entityType: "organizations" }));
  const contacts = testView(12, { name: copy.lists.views.defaultName(2) });
  serveViews([...taken, contacts]);
  const { router } = renderList(`/organizations?q=acme&group=kind`);
  await screen.findByText("list");
  await viewsIn();
  const before = stateOf();

  let created: SavedView | undefined;
  await act(async () => {
    created = await views().saveAsNew();
  });

  expect(created?.name).toBe(copy.lists.views.defaultName(2));
  expect(created?.state).toEqual({ ...before, search: "" });
  expect(router.state.location.search).toEqual({ view: created?.id, q: "acme" });
  expect(list().viewQuery.data?.id).toBe(created?.id);
  expect(stateOf()).toEqual(before);
  expect(list().dirty).toBe(false);
});

test("save as new from a view starts from that view's live state", async () => {
  loaded.current = listData;
  const { router } = await openView(near, "&q=beta&group=kind");

  let created: SavedView | undefined;
  await act(async () => {
    created = await views().saveAsNew();
  });

  expect(created?.name).toBe(copy.lists.views.defaultName(1));
  expect(created?.state).toEqual({ ...near.state, group: "kind" });
  expect(router.state.location.search).toEqual({ view: created?.id, q: "beta" });
  expect(viewsApi().views.find(({ id }) => id === near.id)?.state).toEqual(near.state);
});

test("deleting the current view lands on All, and Undo brings the view back and returns to it", async () => {
  loaded.current = listData;
  const { router, queryClient } = await openView(near, "&q=beta");

  await act(() => views().remove(near.id));
  expect(router.state.location.search).toEqual({});
  expect(stateOf()).toEqual(defaultListState(organizationType));
  expect(views().views.data?.map(({ id }) => id)).toEqual([other.id]);

  viewsApi().views = [near, ...viewsApi().views];
  await act(() => queryClient.invalidateQueries());
  await waitFor(() => expect(views().views.data?.map(({ id }) => id)).toEqual([near.id, other.id]));
  await waitFor(() => expect(router.state.location.search).toEqual({ view: near.id }));
  expect(list().viewQuery.data?.id).toBe(near.id);
});

test("a deleted view brought back while another view is shown leaves the list on that view", async () => {
  loaded.current = listData;
  const { router, queryClient } = await openView(near);

  await act(() => views().remove(near.id));
  await act(() => views().switchTo(other.id));
  viewsApi().views = [near, ...viewsApi().views];
  await act(() => queryClient.invalidateQueries());
  await waitFor(() => expect(views().views.data?.map(({ id }) => id)).toEqual([near.id, other.id]));
  expect(router.state.location.search).toEqual({ view: other.id });
});

test("deleting another view leaves the list alone", async () => {
  loaded.current = listData;
  const { router } = await openView(near, "&q=beta");

  await act(() => views().remove(other.id));
  expect(router.state.location.search).toEqual({ view: near.id, q: "beta" });
  expect(list().viewQuery.data?.id).toBe(near.id);
});

test("renaming keeps the list as it was", async () => {
  loaded.current = listData;
  const { router } = await openView(near, "&group=kind");

  await act(() => views().rename(near.id, "Close by"));
  await waitFor(() => expect(list().viewQuery.data?.name).toBe("Close by"));
  expect(router.state.location.search).toEqual({ view: near.id, group: "kind" });
  expect(list().dirty).toBe(true);
});

test("a save, rename or delete that fails leaves the list as it was and rejects", async () => {
  loaded.current = listData;
  const { router } = await openView(near, "&group=kind");
  const served = viewsApi().fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    init?.method && init.method !== "GET" ? Response.json({ message: "The app is busy." }, { status: 503 }) : served(url, init),
  );

  for (const write of [() => views().save(), () => views().saveAsNew(), () => views().remove(near.id)]) {
    expect(await failure(write)).toBeInstanceOf(ApiError);
    expect(router.state.location.search).toEqual({ view: near.id, group: "kind" });
    expect(list().dirty).toBe(true);
  }
  expect(viewsApi().views).toEqual([near, other]);
});

test("a rename to a taken name rejects with the error at the name", async () => {
  await openView(near);

  const error = await failure(() => views().rename(near.id, "other"));
  expect(error).toBeInstanceOf(ApiError);
  expect((error as ApiError).errors?.name).toBeDefined();
  expect(list().viewQuery.data?.name).toBe("Near");
});

test("save does not store the search, and the box keeps what was typed", async () => {
  loaded.current = listData;
  const { router } = await openView(near, "&q=%20beta%20&group=kind");

  await act(() => views().save());

  expect(viewsApi().views.find(({ id }) => id === near.id)?.state).toEqual({ ...near.state, group: "kind" });
  expect(router.state.location.search).toEqual({ view: near.id, q: " beta " });
  await waitFor(() => expect(views().dirty).toBe(false));
});

test("save on a fixed view writes its filters and sort into the built-in view's row, not the search, and adds no view to the URL", async () => {
  loaded.current = applicationData;
  const { router } = await openPipeline(`?filters=${filtersParam([offers])}&q=beta`);

  await act(() => views().save());

  const patch = viewsApi().fetch.mock.calls.find(([, init]) => init?.method === "PATCH");
  expect(patch?.[0]).toBe(`/api/views/${pipeline.id}`);
  expect(JSON.parse(String(patch?.[1]?.body)).state.search).toBe("");
  expect(viewsApi().views.find(({ id }) => id === pipeline.id)?.state).toEqual({ ...pipelineState, filters: [offers] });
  expect(router.state.location.search).toEqual({ q: "beta" });
  expect(stateOf()).toEqual({ ...pipelineState, search: "beta", filters: [offers] });
  expect(list().dirty).toBe(false);
});

test.each([
  ["hidden columns", { hiddenColumns: [offer] }, { hide: [offer] }],
  ["hide empty", { hideEmpty: true }, { empty: true }],
  ["card fields", { cardFields: ["role"] }, { card: ["role"] }],
] as const)("on a fixed view a change to %s goes to the URL, is an unsaved change, saves into its row, and Reset clears it", async (_name, patch, params) => {
  loaded.current = applicationData;
  const { router } = await openPipeline("?q=beta");

  await act(() => list().change(patch));
  expect(router.state.location.search).toEqual({ q: "beta", ...params });
  expect(list().dirty).toBe(true);

  await act(() => list().reset());
  expect(router.state.location.search).toEqual({ q: "beta" });
  expect(list().dirty).toBe(false);

  await act(() => list().change(patch));
  await act(() => views().save());
  expect(viewsApi().views.find(({ id }) => id === pipeline.id)?.state).toEqual({ ...pipelineState, ...patch });
  expect(router.state.location.search).toEqual({ q: "beta" });
  expect(stateOf()).toEqual({ ...pipelineState, search: "beta", ...patch });
  expect(list().dirty).toBe(false);
});

test("a setting changed while a fixed view saves stays as a change, with no view in the URL", async () => {
  loaded.current = applicationData;
  const { router } = await openPipeline(`?sort=${sortParam("role", "asc")}`);
  let answer: () => void = () => {};
  const served = viewsApi().fetch;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) =>
    init?.method === "PATCH" ? new Promise<Response>((done) => (answer = () => void served(url, init).then(done))) : served(url, init),
  );

  let saving: Promise<void> = Promise.resolve();
  act(() => {
    saving = views().save();
  });
  await act(() => list().change({ filters: [offers] }));
  await act(async () => {
    answer();
    await saving;
  });

  expect(router.state.location.search).toEqual({ filters: [offers] });
  expect(list().dirty).toBe(true);
});
