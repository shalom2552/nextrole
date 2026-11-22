import { contactType, defaultListState, organizationType } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApiError } from "../api/client";
import { createQueryClient } from "../api/query-client";
import { fakeViewsApi, testView } from "./fake-api";
import { useCreateView, useDeleteView, useSavedViews, useUpdateView } from "./api";

const recent = testView(1, { name: "Recent" });
const acme = testView(2, { name: "Acme", entityType: "organizations" });

let api: ReturnType<typeof fakeViewsApi>;

beforeEach(() => {
  api = fakeViewsApi([{ ...recent }, { ...acme }], async () => Response.json({ message: "No such route." }, { status: 404 }));
  vi.stubGlobal("fetch", api.fetch);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createQueryClient()}>{children}</QueryClientProvider>;
}

function useViews() {
  return {
    views: useSavedViews(contactType),
    create: useCreateView(contactType),
    update: useUpdateView(contactType),
    remove: useDeleteView(contactType),
  };
}

const names = (views: { name: string }[] | undefined) => views?.map((view) => view.name);
async function failure(write: () => Promise<unknown>) {
  let error: unknown;
  await act(async () => {
    error = await write().catch((caught: unknown) => caught);
  });
  return error;
}

const sorted = { ...defaultListState(contactType), search: "ada" };

test("lists the views of one record type", async () => {
  const { result } = renderHook(() => useViews(), { wrapper });

  await waitFor(() => expect(names(result.current.views.data)).toEqual(["Recent"]));
});

test("creating a view adds it to the list", async () => {
  const { result } = renderHook(() => useViews(), { wrapper });
  await waitFor(() => expect(result.current.views.data).toBeDefined());

  await act(() => result.current.create.mutateAsync({ name: "Ada", state: sorted }));

  await waitFor(() => expect(names(result.current.views.data)).toEqual(["Recent", "Ada"]));
  expect(result.current.views.data?.[1]?.state).toEqual(sorted);
});

test("renaming a view keeps its state", async () => {
  const { result } = renderHook(() => useViews(), { wrapper });
  await waitFor(() => expect(result.current.views.data).toBeDefined());

  await act(() => result.current.update.mutateAsync({ id: recent.id, patch: { name: "Latest" } }));

  await waitFor(() => expect(names(result.current.views.data)).toEqual(["Latest"]));
  expect(result.current.views.data?.[0]?.state).toEqual(recent.state);
});

test("saving a state into a view keeps its name", async () => {
  const { result } = renderHook(() => useViews(), { wrapper });
  await waitFor(() => expect(result.current.views.data).toBeDefined());

  await act(() => result.current.update.mutateAsync({ id: recent.id, patch: { state: sorted } }));

  await waitFor(() => expect(result.current.views.data?.[0]?.state).toEqual(sorted));
  expect(names(result.current.views.data)).toEqual(["Recent"]);
});

test("deleting a view drops it from the list", async () => {
  const { result } = renderHook(() => useViews(), { wrapper });
  await waitFor(() => expect(result.current.views.data).toBeDefined());

  await act(() => result.current.remove.mutateAsync(recent.id));

  await waitFor(() => expect(result.current.views.data).toEqual([]));
});

test("a name taken on the same type is refused in any letter case, and allowed on another type", async () => {
  const { result } = renderHook(() => useViews(), { wrapper });
  await waitFor(() => expect(result.current.views.data).toBeDefined());

  const refused = await failure(() => result.current.create.mutateAsync({ name: "rEcEnT", state: sorted }));
  expect(refused).toBeInstanceOf(ApiError);
  expect(refused).toMatchObject({ status: 409, errors: { name: expect.any(String) } });

  const other = renderHook(() => useCreateView(organizationType), { wrapper });
  await act(() => other.result.current.mutateAsync({ name: "Recent", state: defaultListState(organizationType) }));
  expect(api.views.filter((view) => view.name === "Recent")).toHaveLength(2);
});

test("a built-in view's name is free for a user view, and its own save keeps working", async () => {
  const pipeline = testView(3, { name: "Pipeline", key: "pipeline" });
  api.views = [...api.views, pipeline];
  const { result } = renderHook(() => useViews(), { wrapper });
  await waitFor(() => expect(result.current.views.data).toBeDefined());

  await act(() => result.current.create.mutateAsync({ name: "Pipeline", state: sorted }));
  await act(() => result.current.update.mutateAsync({ id: pipeline.id, patch: { name: "Pipeline", state: sorted } }));

  expect(api.views.filter((view) => view.name === "Pipeline").map((view) => view.key)).toEqual(["pipeline", null]);
});

test("an unknown id is refused", async () => {
  const { result } = renderHook(() => useViews(), { wrapper });

  const refused = await failure(() => result.current.remove.mutateAsync(acme.id.replace(/\d$/, "9")));

  expect(refused).toMatchObject({ status: 404 });
});
