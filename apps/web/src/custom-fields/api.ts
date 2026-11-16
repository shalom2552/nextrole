import {
  type CustomFieldDefinition,
  type CustomFieldKind,
  type CustomFieldDraft,
  type CustomFieldLoss,
  type EntityType,
  linkableTypes,
  type ListChoice,
  type ResolvedEntityType,
  resolveEntityType,
  type Written,
} from "@jobtracker/shared";
import { useQueries, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { customFieldKindLabels } from "./kind-labels";
import { dropRow, putRow } from "../api/cache";
import { apiRequest } from "../api/client";
import { allLoaded, type LoadingQuery } from "../api/query-client";
import { customFieldsKey, entitiesKey, userListsKey } from "../api/keys";
import { useListTitle } from "../option-lists/api";
import { useUndoableMutation } from "../undo/undo";

export type CustomFieldListing = CustomFieldDefinition & { filled: number };

export type CustomFieldPatch = Partial<Pick<CustomFieldDefinition, "label" | "showInTable">> & Record<string, unknown>;

const noDefinitions: readonly CustomFieldListing[] = [];

const typeKey = (type: EntityType) => [...customFieldsKey, type.slug];

const customFieldsOptions = (type: EntityType) => ({
  queryKey: typeKey(type),
  queryFn: () => apiRequest<CustomFieldListing[]>(`/api/custom-fields?entityType=${type.slug}`),
});

// A kind or settings change converts values on the api, which reads dates in the user's zone.
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export async function previewCustomField(id: string, patch: CustomFieldPatch): Promise<CustomFieldLoss[]> {
  const { lost } = await apiRequest<{ lost: CustomFieldLoss[] }>(`/api/custom-fields/${id}/preview`, {
    method: "POST",
    body: { ...patch, timeZone: timeZone() },
  });
  return lost;
}

export function useCustomFields(type: EntityType) {
  return useQuery(customFieldsOptions(type));
}

// Every custom field of every type, as one load; shares each type's cache with useCustomFields.
export function useAllCustomFields(types: readonly EntityType[]): LoadingQuery<CustomFieldListing[]> {
  const all = useQueries({ queries: types.map(customFieldsOptions), combine: allLoaded });
  return { ...all, data: all.data?.flat() };
}

// The type with its custom fields, and the load of those. Until they are in (or when they failed) the type has only its
// built-in fields, so a page waits on `fields` too (`bothLoaded`) rather than show a record or form missing some.
export function useResolvedType(type: EntityType): { type: ResolvedEntityType; fields: LoadingQuery<CustomFieldListing[]> } {
  const fields = useCustomFields(type);
  const definitions = fields.data ?? noDefinitions;
  const resolved = useMemo(() => resolveEntityType(type, definitions), [type, definitions]);
  return { type: resolved, fields };
}

// A definition write changes what records of its type show, so that type's entity queries refetch too, and one
// that makes a list (`list: { new: name }`) adds to the user lists.
const typeWrites = (type: EntityType) => [typeKey(type), [...entitiesKey, type.slug], userListsKey];

// A new field goes last.
export function useCreateCustomField(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (draft: CustomFieldDraft<ListChoice>) =>
      apiRequest<Written<CustomFieldListing>>("/api/custom-fields", { method: "POST", body: { entityType: type.slug, ...draft } }),
    cache: (queryClient, field) => putRow(queryClient, typeKey(type), field),
    refetch: typeWrites(type),
  });
}

type PatchVariables = { id: string; patch: CustomFieldPatch; lost?: readonly CustomFieldLoss[]; name?: string };

const on = (value: unknown) => (value ? "on" : "off");

// A toast is for a type change or a change that clears values; the rest show at once and stay silent.
function patchToast({ patch, lost, name = "Field" }: PatchVariables, listTitle: (ref: string) => string): string | null {
  if (typeof patch.kind === "string") return `“${name}” is now ${customFieldKindLabels[patch.kind as CustomFieldKind]}`;
  if ((lost?.length ?? 0) === 0) return null;
  if ("list" in patch) {
    const list = patch.list as ListChoice;
    return `List set to ${typeof list === "object" ? list.new : listTitle(list)}`;
  }
  if ("target" in patch) return `Links to set to ${linkableTypes.find((candidate) => candidate.slug === patch.target)?.labels.plural ?? "records"}`;
  if ("several" in patch) return `Allow multiple ${on(patch.several)}`;
  if ("time" in patch) return `Include time ${on(patch.time)}`;
  for (const [key, label] of [["min", "Min"], ["max", "Max"]] as const) {
    if (key in patch) return patch[key] === null ? `${label} cleared` : `${label} set to ${patch[key]}`;
  }
  return null;
}

export function usePatchCustomField(type: EntityType) {
  const listTitle = useListTitle();
  return useUndoableMutation({
    // `lost` is what the preview showed; the api refuses (409) when the change would clear anything else.
    mutationFn: ({ id, patch, lost }: PatchVariables) =>
      apiRequest<Written<CustomFieldListing>>(`/api/custom-fields/${id}`, { method: "PATCH", body: { ...patch, lost, timeZone: timeZone() } }),
    // Every type change can be undone, since even a lossless one rewrites values (5 becomes "5").
    undoable: ({ patch, lost }) => typeof patch.kind === "string" || (lost?.length ?? 0) > 0,
    toastLabel: (variables) => patchToast(variables, listTitle),
    cache: (queryClient, field) => putRow(queryClient, typeKey(type), field),
    refetch: typeWrites(type),
  });
}

// The api answers with the type's fields in their new order.
export function useReorderCustomFields(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (ids: string[]) =>
      apiRequest<Written<CustomFieldListing[]>>("/api/custom-fields/order", { method: "PUT", body: { entityType: type.slug, ids } }),
    cache: (queryClient, fields) => queryClient.setQueryData(typeKey(type), fields),
    refetch: typeWrites(type),
  });
}

export function useDeleteCustomField(type: EntityType) {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<CustomFieldDefinition>>(`/api/custom-fields/${id}`, { method: "DELETE" }),
    undoable: true,
    errorToast: "Couldn't delete field.",
    cache: (queryClient, field) => dropRow(queryClient, typeKey(type), field.id),
    refetch: typeWrites(type),
  });
}
