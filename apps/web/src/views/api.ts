import { copy, entityTypeOf, entityTypes, viewOrderPath, viewWidgetTitle } from "@nextrole/shared";
import type { EntityRecord, EntityType, SavedView, SavedViewDraft, SavedViewPatch, SourceNames, ViewCut, Written } from "@nextrole/shared";
import { type QueryClient, type QueryKey, type UseQueryResult, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo } from "react";
import { pendingTicks, tickKey } from "../api/pending-ticks";
import { dropRow, putRow } from "../api/cache";
import { apiRequest, browserTimeZone } from "../api/client";
import { viewCutRoot } from "../api/keys";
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
    if (data) return new Map(data.flatMap(({ views }) => views.map((view) => [view.id, viewWidgetTitle(view)] as const)));
    return error ? noViewNames : undefined;
  }, [asks, data, error]);
}

interface CutAsked {
  id: string;
  show: number;
  today: string;
  timeZone: string;
}

const cutKey = (asked: CutAsked): QueryKey => [...viewCutRoot, asked];

const askedIn = (key: QueryKey) => key.at(-1) as Partial<CutAsked> | undefined;

export type KeptCut = ViewCut & { kept?: readonly string[] };

function keptRows(queryClient: QueryClient, answer: ViewCut, before: KeptCut | undefined): KeptCut {
  const type = entityTypeOf(answer.view.entityType);
  const rule = type?.done;
  if (!type || !rule || !before) return answer;
  const pending = pendingTicks(queryClient);
  const answered = new Set(answer.groups.flatMap((group) => group.rows.map((row) => row.id)));
  const ticked = (row: EntityRecord) => rule.is(row.values) || pending.get(tickKey(type.slug, row.id)) === true;
  const kept: string[] = [];
  const groups = answer.groups.map((group) => {
    const rows = [...group.rows];
    const was = before.groups.find((other) => other.key === group.key)?.rows ?? [];
    for (const [at, row] of was.entries()) {
      if (answered.has(row.id) || !ticked(row)) continue;
      rows.splice(Math.min(at, rows.length), 0, row);
      kept.push(row.id);
    }
    return rows.length === group.rows.length ? group : { ...group, rows, count: group.count + rows.length - group.rows.length };
  });
  return kept.length === 0 ? answer : { ...answer, groups, matched: answer.matched + kept.length, kept };
}

export function useViewCut(id: string | null, show: number) {
  const today = useToday();
  const timeZone = browserTimeZone();
  const queryClient = useQueryClient();
  const path = `/api/views/${id}/cut?${new URLSearchParams({ show: String(show), today, timeZone })}`;
  return useQueryRefetchedAtNext<KeptCut>(cutKey({ id: id ?? "", show, today, timeZone }), path, {
    enabled: id !== null,
    placeholderData: (previous, previousQuery) => (previousQuery && askedIn(previousQuery.queryKey)?.id === id ? previous : undefined),
    kept: (answer, before) => keptRows(queryClient, answer, before),
  });
}

export function useViewCutTicksForgotten() {
  const queryClient = useQueryClient();
  useEffect(
    () => () => {
      queryClient.setQueriesData<KeptCut>({ queryKey: viewCutRoot }, (cut) => {
        if (!cut?.kept) return undefined;
        const kept = new Set(cut.kept);
        const groups = cut.groups.map((group) => {
          const rows = group.rows.filter((row) => !kept.has(row.id));
          return { ...group, rows, count: group.count - (group.rows.length - rows.length) };
        });
        const { kept: _, ...rest } = cut;
        return { ...rest, groups, matched: cut.matched - kept.size };
      });
    },
    [queryClient],
  );
}

export function useCreateView(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (draft: Omit<SavedViewDraft, "entityType">) => apiRequest<Written<SavedView>>("/api/views", { method: "POST", body: { entityType: type.slug, ...draft } }),
    said: { kind: "saved" },
    cache: (queryClient, view) => putRow(queryClient, typeKey(type), view),
    refetch: [typeKey(type)],
  });
}

type UpdateVariables = { id: string; patch: SavedViewPatch; filtered?: boolean };

export function useUpdateView(type: EntityType) {
  return useUndoableMutation({
    mutationFn: ({ id, patch }: UpdateVariables) => apiRequest<Written<SavedView>>(`/api/views/${id}`, { method: "PATCH", body: patch }),
    said: ({ filtered = false }) => ({ kind: filtered ? "changed" : "edited", thing: copy.terms.view }),
    cache: (queryClient, view) => putRow(queryClient, typeKey(type), view),
    refetch: [typeKey(type)],
  });
}

export function useDeleteView(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<SavedView>>(`/api/views/${id}`, { method: "DELETE" }),
    said: { kind: "deleted", thing: copy.terms.view },
    errorToast: copy.lists.views.deleteError,
    cache: (queryClient, view) => dropRow(queryClient, typeKey(type), view.id),
    refetch: [typeKey(type)],
  });
}

interface ViewOrder {
  ids: string[];
  madeDefault: boolean;
}

export function useReorderViews(type: EntityType) {
  return useUndoableMutation({
    mutationFn: ({ ids }: ViewOrder) => apiRequest<Written<SavedView[]>>(viewOrderPath, { method: "PUT", body: { entityType: type.slug, ids } }),
    said: ({ madeDefault }) => ({ kind: madeDefault ? "madeDefault" : "reordered", thing: copy.terms.view }),
    cache: (queryClient, views) => queryClient.setQueryData(typeKey(type), views),
    refetch: [typeKey(type)],
  });
}
