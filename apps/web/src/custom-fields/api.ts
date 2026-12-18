import {
  copy,
  type CustomFieldDefinition,
  type CustomFieldDraft,
  type CustomFieldLoss,
  type CustomFieldPreview,
  type CustomFieldSwitch,
  doneFieldOf,
  type EntitySlug,
  type EntityType,
  type FieldsOnCards,
  fieldsOnCards,
  type ListChoice,
  customFieldSwitches,
  type ResolvedEntityType,
  resolveEntityType,
  type Written,
} from "@nextrole/shared";
import { type QueryClient, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { dropRow, putRow } from "../api/cache";
import { apiRequest, browserTimeZone } from "../api/client";
import { allLoaded, type LoadingQuery } from "../api/query-client";
import { customFieldsOf, entitiesKey, filledCountsKey, userListsKey } from "../api/keys";
import { useUndoableMutation } from "../undo/undo";
import { entityLooks } from "../entities/look";

export type CustomFieldPatch = Partial<Pick<CustomFieldDefinition, "label" | CustomFieldSwitch>> & Record<string, unknown>;

const noDefinitions: readonly CustomFieldDefinition[] = [];

const typeKey = (type: EntityType) => customFieldsOf(type.slug);

const customFieldsOptions = (type: EntityType) => ({
  queryKey: typeKey(type),
  queryFn: () => apiRequest<CustomFieldDefinition[]>(`/api/custom-fields?entityType=${type.slug}`),
});

export async function previewCustomField(id: string, patch: CustomFieldPatch): Promise<CustomFieldLoss[]> {
  const { lost } = await apiRequest<CustomFieldPreview>(`/api/custom-fields/${id}/preview`, {
    method: "POST",
    body: { ...patch, timeZone: browserTimeZone() },
  });
  return lost;
}

export function useCustomFields(type: EntityType) {
  return useQuery(customFieldsOptions(type));
}

const countsKey = (type: EntityType) => [...filledCountsKey, type.slug];

export function useFilledCounts(type: EntityType) {
  return useQuery({
    queryKey: countsKey(type),
    queryFn: () => apiRequest<Record<string, number>>(`/api/custom-fields/filled?entityType=${type.slug}`),
  });
}

export function useAllCustomFields(types: readonly EntityType[]): LoadingQuery<CustomFieldDefinition[]> {
  const all = useQueries({ queries: types.map(customFieldsOptions), combine: allLoaded });
  const data = useMemo(() => all.data?.flat(), [all.data]);
  return { ...all, data };
}

export function useResolvedType(type: EntityType): { type: ResolvedEntityType; fields: LoadingQuery<CustomFieldDefinition[]> } {
  const fields = useCustomFields(type);
  const definitions = fields.data ?? noDefinitions;
  const resolved = useMemo(() => resolveEntityType(type, definitions), [type, definitions]);
  return { type: resolved, fields };
}

export function useFieldsOnCards(type: EntityType): FieldsOnCards {
  const { type: resolved } = useResolvedType(type);
  const age = entityLooks[type.slug as EntitySlug]?.cardAge;
  return useMemo(() => fieldsOnCards(resolved, age), [resolved, age]);
}

const fieldWrites = (type: EntityType) => [typeKey(type), [...entitiesKey, type.slug], userListsKey];
const typeWrites = (type: EntityType) => [...fieldWrites(type), countsKey(type)];
const keepsValues = (patch: CustomFieldPatch) => Object.keys(patch).every((key) => key === "label" || key === "done" || (customFieldSwitches as string[]).includes(key));

export function useCreateCustomField(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (draft: CustomFieldDraft<ListChoice>) => apiRequest<Written<CustomFieldDefinition>>("/api/custom-fields", { method: "POST", body: { entityType: type.slug, ...draft } }),
    said: { kind: "added", thing: copy.terms.field },
    cache: (queryClient, field) => putRow(queryClient, typeKey(type), field),
    refetch: typeWrites(type),
  });
}

type PatchVariables = { id: string; patch: CustomFieldPatch; lost?: readonly CustomFieldLoss[] };

function doneTakenFrom(queryClient: QueryClient, type: EntityType, id: string, patch: CustomFieldPatch): string | undefined {
  if (typeof patch.done !== "string") return undefined;
  return doneFieldOf((queryClient.getQueryData<CustomFieldDefinition[]>(typeKey(type)) ?? []).filter((field) => field.id !== id))?.label;
}

export function usePatchCustomField(type: EntityType) {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationFn: ({ id, patch, lost }: PatchVariables) =>
      apiRequest<Written<CustomFieldDefinition>>(`/api/custom-fields/${id}`, { method: "PATCH", body: { ...patch, lost, timeZone: browserTimeZone() } }),
    said: ({ id, patch, lost }) => {
      const taken = doneTakenFrom(queryClient, type, id, patch);
      if (taken) return { kind: "changed", thing: copy.terms.field, note: copy.fields.doneTakenFrom(taken) };
      return { kind: typeof patch.kind === "string" || (lost?.length ?? 0) > 0 ? "changed" : "edited", thing: copy.terms.field };
    },
    cache: (queryClient, field) => putRow(queryClient, typeKey(type), field),
    refetch: ({ patch }) => (keepsValues(patch) ? fieldWrites(type) : typeWrites(type)),
  });
}

export function useReorderCustomFields(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (ids: string[]) => apiRequest<Written<CustomFieldDefinition[]>>("/api/custom-fields/order", { method: "PUT", body: { entityType: type.slug, ids } }),
    said: { kind: "reordered", thing: copy.terms.field },
    cache: (queryClient, fields) => queryClient.setQueryData(typeKey(type), fields),
    refetch: fieldWrites(type),
  });
}

export function useDeleteCustomField(type: EntityType, label: string) {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<CustomFieldDefinition>>(`/api/custom-fields/${id}`, { method: "DELETE" }),
    said: { kind: "deleted", thing: copy.terms.field },
    errorToast: copy.fields.deleteError(label),
    cache: (queryClient, field) => dropRow(queryClient, typeKey(type), field.id),
    refetch: typeWrites(type),
  });
}
