import { copy, entityTypes } from "@nextrole/shared";
import type { EntityType, SavedView, SavedViewDraft, SavedViewPatch, ViewCut, Written } from "@nextrole/shared";
import { type QueryKey, type UseQueryResult, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { dropRow, putRow } from "../api/cache";
import { apiRequest, browserTimeZone } from "../api/client";
import { entitiesKey } from "../api/keys";
import { allLoaded, type LoadingQuery } from "../api/query-client";
import { useRefetchAt } from "../entities/use-refetch-when-due";
import { useToday } from "../hooks/use-today";
import { useUndoableMutation } from "../undo/undo";

const viewsKey = ["views"];

const typeKey = (type: EntityType) => [...viewsKey, type.slug];

const savedViewsOptions = (type: EntityType) => ({
  queryKey: typeKey(type),
  queryFn: () => apiRequest<SavedView[]>(`/api/views?entityType=${type.slug}`),
});

export function useSavedViews(type: EntityType) {
  return useQuery(savedViewsOptions(type));
}

export interface TypeViews {
  type: EntityType;
  views: readonly SavedView[];
}

function byType(results: UseQueryResult<SavedView[]>[]): LoadingQuery<TypeViews[]> {
  const all = allLoaded(results);
  return { ...all, data: all.data?.map((views, at) => ({ type: entityTypes[at] as EntityType, views })) };
}

export function useEverySavedView(): LoadingQuery<TypeViews[]> {
  return useQueries({ queries: entityTypes.map(savedViewsOptions), combine: byType });
}

const cutKey = (id: string, show: number, today: string, timeZone: string): QueryKey => [...entitiesKey, "views", id, "cut", show, today, timeZone];

export function useViewCut(id: string | null, show: number) {
  const queryClient = useQueryClient();
  const today = useToday();
  const timeZone = browserTimeZone();
  const queryKey = cutKey(id ?? "", show, today, timeZone);
  const query = useQuery({
    queryKey,
    enabled: id !== null,
    queryFn: () => apiRequest<ViewCut>(`/api/views/${id}/cut?${new URLSearchParams({ show: String(show), today, timeZone })}`),
    placeholderData: (previous, previousQuery) => (previousQuery?.queryKey[2] === id ? previous : undefined),
  });
  const next = query.data?.next;
  useRefetchAt(typeof next === "string" ? Date.parse(next) : null, () => queryClient.invalidateQueries({ queryKey }, { cancelRefetch: false }));
  return query;
}

export function useCreateView(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (draft: Omit<SavedViewDraft, "entityType">) =>
      apiRequest<Written<SavedView>>("/api/views", { method: "POST", body: { entityType: type.slug, ...draft } }),
    toastLabel: () => null,
    cache: (queryClient, view) => putRow(queryClient, typeKey(type), view),
    refetch: [typeKey(type)],
  });
}

type UpdateVariables = { id: string; patch: SavedViewPatch };

export function useUpdateView(type: EntityType) {
  return useUndoableMutation({
    mutationFn: ({ id, patch }: UpdateVariables) => apiRequest<Written<SavedView>>(`/api/views/${id}`, { method: "PATCH", body: patch }),
    toastLabel: ({ patch }) => (patch.name === undefined ? undefined : null),
    cache: (queryClient, view) => putRow(queryClient, typeKey(type), view),
    refetch: [typeKey(type)],
  });
}

export function useDeleteView(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<SavedView>>(`/api/views/${id}`, { method: "DELETE" }),
    undoable: true,
    errorToast: copy.lists.views.deleteError,
    cache: (queryClient, view) => dropRow(queryClient, typeKey(type), view.id),
    refetch: [typeKey(type)],
  });
}
