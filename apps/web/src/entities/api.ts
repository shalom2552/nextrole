import type { EntityRecord, EntityType, EntityValues, Written } from "@jobtracker/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError, apiRequest } from "../api/client";
import { customFieldsKey } from "../custom-fields/api";
import { useUndoableMutation } from "../undo/undo";

const entitiesKey = ["entities"];

function typePath(type: EntityType): string {
  return `/api/entities/${type.slug}`;
}

function recordApiPath(type: EntityType, id: string): string {
  return `${typePath(type)}/${id}`;
}

export function useEntityList(type: EntityType) {
  return useQuery({
    queryKey: [...entitiesKey, type.slug, "list"],
    queryFn: () => apiRequest<EntityRecord[]>(typePath(type)),
  });
}

export function useEntity(type: EntityType, id: string) {
  return useQuery({
    queryKey: [...entitiesKey, type.slug, id],
    queryFn: () => apiRequest<EntityRecord>(recordApiPath(type, id)),
    retry: (failures, error) => !(error instanceof ApiError && error.status === 404) && failures < 3,
  });
}

// A write can reach records of other types (a delete cascades), so every entity query refetches. Field definitions carry
// each field's filled count, so they refetch too.
function useInvalidateEntities() {
  const queryClient = useQueryClient();
  return () => Promise.all([queryClient.invalidateQueries({ queryKey: entitiesKey }), queryClient.invalidateQueries({ queryKey: customFieldsKey })]);
}

export function useCreateEntity(type: EntityType) {
  const invalidate = useInvalidateEntities();
  return useUndoableMutation({
    mutationFn: (values: EntityValues) => apiRequest<Written<EntityRecord>>(typePath(type), { method: "POST", body: values }),
    onSuccess: invalidate,
  });
}

export function useUpdateEntity(type: EntityType) {
  const invalidate = useInvalidateEntities();
  return useUndoableMutation({
    mutationFn: ({ id, values }: { id: string; values: EntityValues }) =>
      apiRequest<Written<EntityRecord>>(recordApiPath(type, id), { method: "PATCH", body: values }),
    onSuccess: invalidate,
  });
}

// The refetch waits for `onDeleted`, so a page showing the record has left before it could read as missing.
export function useDeleteEntity(type: EntityType, onDeleted: () => Promise<unknown>) {
  const invalidate = useInvalidateEntities();
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<EntityRecord>>(recordApiPath(type, id), { method: "DELETE" }),
    undoable: true,
    onSuccess: async () => {
      await onDeleted();
      return invalidate();
    },
  });
}

export async function fetchEntityReferences(type: EntityType, id: string): Promise<number> {
  const { count } = await apiRequest<{ count: number }>(`${recordApiPath(type, id)}/references`);
  return count;
}
