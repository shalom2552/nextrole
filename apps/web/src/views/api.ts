import { copy, entityTypes, viewTitle } from "@nextrole/shared";
import type { EntityType, SavedView, SavedViewDraft, SavedViewPatch, SourceNames, ViewCut, Written } from "@nextrole/shared";
import { type QueryKey, type UseQueryResult, useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { dropRow, putRow } from "../api/cache";
import { apiRequest, browserTimeZone } from "../api/client";
import { entitiesKey } from "../api/keys";
import { allLoaded, type LoadingQuery } from "../api/query-client";
import { useQueryRefetchedAtNext } from "../entities/use-refetch-when-due";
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

interface TypeViews {
  type: EntityType;
  views: readonly SavedView[];
}

const viewTypes = entityTypes.filter((type) => type.capabilities.savedViews);

function byType(results: UseQueryResult<SavedView[]>[]): LoadingQuery<TypeViews[]> {
  const all = allLoaded(results);
  return { ...all, data: all.data?.map((views, at) => ({ type: viewTypes[at] as EntityType, views })) };
}

export function useEverySavedView(enabled = true): LoadingQuery<TypeViews[]> {
  return useQueries({ queries: viewTypes.map((type) => ({ ...savedViewsOptions(type), enabled })), combine: byType });
}

const noViewNames: SourceNames = new Map();

export function useViewNames(asks: boolean): SourceNames | undefined {
  const { data, error } = useEverySavedView(asks);
  return useMemo(() => {
    if (!asks) return noViewNames;
    if (data) return new Map(data.flatMap(({ views }) => views.map((view) => [view.id, viewTitle(view)] as const)));
    return error ? noViewNames : undefined;
  }, [asks, data, error]);
}

interface CutAsked {
  id: string;
  show: number;
  today: string;
  timeZone: string;
}

const cutKey = (asked: CutAsked): QueryKey => [...entitiesKey, "views", "cut", asked];

const askedIn = (key: QueryKey) => key.at(-1) as Partial<CutAsked> | undefined;

export function useViewCut(id: string | null, show: number) {
  const today = useToday();
  const timeZone = browserTimeZone();
  const path = `/api/views/${id}/cut?${new URLSearchParams({ show: String(show), today, timeZone })}`;
  return useQueryRefetchedAtNext<ViewCut>(cutKey({ id: id ?? "", show, today, timeZone }), path, {
    enabled: id !== null,
    placeholderData: (previous, previousQuery) => (previousQuery && askedIn(previousQuery.queryKey)?.id === id ? previous : undefined),
  });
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
