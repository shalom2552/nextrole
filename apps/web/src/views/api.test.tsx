import { contactType, defaultListState } from "@nextrole/shared";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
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

const sorted = { ...defaultListState(contactType), sort: { field: "name", direction: "desc" } as const };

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

test("an update puts the view as answered in its place in the list", async () => {
  const { result } = renderHook(() => useViews(), { wrapper });
  await waitFor(() => expect(result.current.views.data).toBeDefined());

  await act(() => result.current.update.mutateAsync({ id: recent.id, patch: { name: "Latest" } }));

  await waitFor(() => expect(names(result.current.views.data)).toEqual(["Latest"]));
  expect(result.current.views.data?.[0]?.state).toEqual(recent.state);
});

test("deleting a view drops it from the list", async () => {
  const { result } = renderHook(() => useViews(), { wrapper });
  await waitFor(() => expect(result.current.views.data).toBeDefined());

  await act(() => result.current.remove.mutateAsync(recent.id));

  await waitFor(() => expect(result.current.views.data).toEqual([]));
});
