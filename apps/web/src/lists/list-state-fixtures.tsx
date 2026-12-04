import {
  applicationType,
  builtInViews,
  defaultListState,
  type EntityType,
  type ListFilter,
  type ListState,
  listFieldsOf,
  organizationType,
  resolveEntityType,
  type SavedView,
} from "@nextrole/shared";
import { type QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createMemoryHistory, createRootRoute, createRoute, createRouter, type RouterHistory, RouterProvider } from "@tanstack/react-router";
import { act, render, screen, waitFor } from "@testing-library/react";
import { expect, vi } from "vitest";
import { createQueryClient } from "../api/query-client";
import { useSavedViews } from "../views/api";
import { fakeViewsApi, testView } from "../views/fake-api";
import type { ListData } from "./use-list-data";
import { type ListStateHandle, useListState, useListUrl } from "./use-list-state";
import { useViews, type ViewsHandle } from "./use-views";

const handles: { list: ListStateHandle | null; views: ViewsHandle | null } = { list: null, views: null };
export const loaded: { current: ListData | undefined } = { current: undefined };

export const noRoute = async () => Response.json({ message: "No such route." }, { status: 404 });
let api: ReturnType<typeof fakeViewsApi>;
export const viewsApi = () => api;

export function serveViews(views: SavedView[]) {
  api = fakeViewsApi(structuredClone(views), noRoute);
  vi.stubGlobal("fetch", api.fetch);
}

export function resetHarness() {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  handles.list = null;
  handles.views = null;
  loaded.current = undefined;
}

function List({ type, viewKey }: { type: EntityType; viewKey?: string }) {
  const saved = useSavedViews(type);
  const list = useListState(useListUrl(type, saved.data, viewKey), loaded.current, saved);
  handles.list = list;
  handles.views = useViews(type, saved, list);
  return <p>list</p>;
}

export const json = (value: unknown) => encodeURIComponent(JSON.stringify(value));
export const sortParam = (field: string, direction: string) => json({ field, direction });
export const filtersParam = (filters: unknown[]) => json(filters);

export function renderList(url: string, queryClient: QueryClient = createQueryClient(), history: RouterHistory = createMemoryHistory({ initialEntries: [url] })) {
  const root = createRootRoute();
  const route = createRoute({ getParentRoute: () => root, path: "/organizations", component: () => <List type={organizationType} /> });
  const pipelineRoute = createRoute({ getParentRoute: () => root, path: "/pipeline", component: () => <List type={applicationType} viewKey="pipeline" /> });
  const router = createRouter({ routeTree: root.addChildren([route, pipelineRoute]), history, scrollToTopSelectors: ["window"] });
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return { router, history, queryClient };
}

export const list = () => handles.list as ListStateHandle;
export const views = () => handles.views as ViewsHandle;
export const stateOf = () => handles.list?.state;

export const viewsIn = () => waitFor(() => expect(handles.views?.views.data).toBeDefined());

export const employer = "00000000-0000-4000-8000-000000000001";
const resolved = resolveEntityType(organizationType, []);
export const listData: ListData = {
  type: resolved,
  fields: listFieldsOf(resolved),
  records: [],
  context: { options: () => [{ id: employer, name: "Employer", position: 0, color: "gray", extras: {} }], linked: () => [] },
};

export const stale: ListFilter = { field: "deleted-field", type: "checkbox", checked: true };
export const live: ListFilter = { field: "kind", type: "options", ids: [employer] };

const sortedByLocation: ListState = { ...defaultListState(organizationType), sort: { field: "location", direction: "desc" } };
export const near = testView(1, { name: "Near", entityType: "organizations", state: { ...sortedByLocation, filters: [live] } });
export const other = testView(2, { name: "Other", entityType: "organizations", state: { ...defaultListState(organizationType), group: "kind" } });

export async function openView(view: SavedView, params = "", saved: SavedView[] = [near, other]) {
  serveViews(saved);
  const rendered = renderList(`/organizations?view=${view.id}${params}`);
  await screen.findByText("list");
  await viewsIn();
  return rendered;
}

export async function failure(write: () => Promise<unknown>) {
  let error: unknown;
  await act(async () => {
    error = await write().catch((caught: unknown) => caught);
  });
  return error;
}

export const offer = "00000000-0000-4000-8000-000000000002";
const application = resolveEntityType(applicationType, []);
export const applicationData: ListData = {
  type: application,
  fields: listFieldsOf(application),
  records: [],
  context: { options: () => [{ id: offer, name: "Offer", position: 0, color: "gray", extras: {} }], linked: () => [] },
};

const pipelineView = builtInViews.find(({ key }) => key === "pipeline");
if (!pipelineView) throw new Error("No pipeline view.");
export const pipelineState = pipelineView.state;
export const pipeline = testView(6, { name: pipelineView.name, entityType: "applications", key: "pipeline", state: pipelineState });
export const offers: ListFilter = { field: "stage", type: "options", ids: [offer] };

export async function openPipeline(params = "", saved: SavedView[] = [pipeline]) {
  serveViews(saved);
  const rendered = renderList(`/pipeline${params}`);
  await screen.findByText("list");
  await viewsIn();
  return rendered;
}
