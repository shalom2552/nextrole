import { copy } from "@nextrole/shared";
import type { EntityType, SavedView, SavedViewDraft, SavedViewPatch, Written } from "@nextrole/shared";
import { useQuery } from "@tanstack/react-query";
import { dropRow, putRow } from "../api/cache";
import { apiRequest } from "../api/client";
import { useUndoableMutation } from "../undo/undo";

const viewsKey = ["views"];

const typeKey = (type: EntityType) => [...viewsKey, type.slug];

export function useSavedViews(type: EntityType) {
  return useQuery({
    queryKey: typeKey(type),
    queryFn: () => apiRequest<SavedView[]>(`/api/views?entityType=${type.slug}`),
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
