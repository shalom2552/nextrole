import {
  isBuiltInList,
  type Option,
  type OptionListDefinition,
  type OptionListRef,
  type OptionListSave,
  optionListDefinition,
  optionLists,
  paletteList,
  type UserOptionList,
  type UserOptionListDraft,
  type UserOptionListPatch,
  userListDefinition,
  type Written,
} from "@jobtracker/shared";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { apiRequest } from "../api/client";
import { userListsKey } from "../api/keys";
import { useUndoableMutation } from "../undo/undo";

const optionListsKey = ["option-lists"];

function listPath(definition: OptionListDefinition): string {
  return `/api/option-lists/${definition.slug}`;
}

export function optionListKey(definition: OptionListDefinition) {
  return [...optionListsKey, definition.slug];
}

// What a set option shows when its list failed to load. Short, since it sits beside its field's label or under its
// column's header, and a user list that failed has no name to give.
export const optionsNotLoaded = "Couldn't load";

export function useOptionList(definition: OptionListDefinition) {
  return useQuery({
    queryKey: optionListKey(definition),
    queryFn: () => apiRequest<Option[]>(listPath(definition)),
  });
}

// One result per definition, in the order given; shares each list's cache with useOptionList.
export function useOptionLists(definitions: readonly OptionListDefinition[]) {
  return useQueries({
    queries: definitions.map((definition) => ({
      queryKey: optionListKey(definition),
      queryFn: () => apiRequest<Option[]>(listPath(definition)),
    })),
  });
}

export function usePalette() {
  return useOptionList(paletteList);
}

// Any write can move records between lists (a deleted Palette color recolors options), so all lists refetch.
function useInvalidateOptionLists() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: optionListsKey });
}

export function useAddOption(definition: OptionListDefinition) {
  const invalidate = useInvalidateOptionLists();
  return useUndoableMutation({
    mutationFn: (name: string) => apiRequest<Written<Option>>(listPath(definition), { method: "POST", body: { name } }),
    onSuccess: invalidate,
  });
}

// A save that deletes an option in use moves records to its replacement, so every query refetches.
export function useSaveOptionList(definition: OptionListDefinition) {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationFn: (save: OptionListSave) => apiRequest<Written<Option[]>>(listPath(definition), { method: "PUT", body: save }),
    undoable: (save) => save.deleted.length > 0,
    toastLabel: (save) => (save.deleted.length > 0 ? undefined : null),
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export interface OptionUsages {
  count: number;
  // False when a required field holds the list, so its records must move to another option.
  clearable: boolean;
}

export function fetchOptionUsages(definition: OptionListDefinition, optionId: string): Promise<OptionUsages> {
  return apiRequest<OptionUsages>(`${listPath(definition)}/${optionId}/usages`);
}


// The lists the user made; built-in lists come from the registry.
function useUserLists() {
  return useQuery({ queryKey: userListsKey, queryFn: () => apiRequest<UserOptionList[]>("/api/option-lists") });
}

// While the user lists load, a user list reads as untitled with its color off; its options load by id meanwhile.
export function useListDefinition(ref: OptionListRef): OptionListDefinition {
  const { data } = useUserLists();
  const found = isBuiltInList(ref) ? undefined : data?.find((list) => list.id === ref);
  return useMemo(
    () => (isBuiltInList(ref) ? optionListDefinition(ref) : userListDefinition(found ?? { id: ref, title: "" })),
    [ref, found],
  );
}

export function useCreateList() {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationFn: (draft: Partial<UserOptionListDraft> & Pick<UserOptionListDraft, "title">) =>
      apiRequest<Written<UserOptionList>>("/api/option-lists", { method: "POST", body: draft }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userListsKey }),
  });
}

export function useUpdateList() {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UserOptionListPatch }) =>
      apiRequest<Written<UserOptionList>>(`/api/option-lists/${id}`, { method: "PATCH", body: patch }),
    toastLabel: () => null,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userListsKey }),
  });
}

// Refused (409, naming the fields) while a field uses the list.
export function useDeleteList() {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<UserOptionList>>(`/api/option-lists/${id}`, { method: "DELETE" }),
    undoable: true,
    // Not the deleted list's options: their refetch would 404 and retry for seconds, holding the delete (and the
    // sheet's close) open. An undo refetches everything anyway.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: userListsKey }),
  });
}

interface ListDefinitions {
  definitions: OptionListDefinition[];
  // The user's lists: until they load (or when they failed), `definitions` holds only the built-in ones.
  userLists: Pick<ReturnType<typeof useUserLists>, "data" | "isSuccess" | "error" | "isFetching" | "refetch">;
}

// Every list a field can hold, built-in and the user's, A to Z. The Palette is not one.
export function useListDefinitions(): ListDefinitions {
  const { data, isSuccess, error, isFetching, refetch } = useUserLists();
  return useMemo(
    () => ({
      definitions: [...optionLists.filter((list) => list.slug !== paletteList.slug), ...(data ?? []).map(userListDefinition)].toSorted((a, b) =>
        a.title.localeCompare(b.title),
      ),
      userLists: { data, isSuccess, error, isFetching, refetch },
    }),
    [data, isSuccess, error, isFetching, refetch],
  );
}

export function useListChoices() {
  const { definitions } = useListDefinitions();
  return useMemo(() => definitions.map((definition) => ({ value: definition.slug, label: definition.title })), [definitions]);
}

// A user list reads as empty until the user lists load.
export function useListTitle(): (ref: OptionListRef) => string {
  const { data } = useUserLists();
  return (ref) => (isBuiltInList(ref) ? optionListDefinition(ref).title : (data?.find((list) => list.id === ref)?.title ?? ""));
}
