import {
  copy,
  isBuiltInList,
  list,
  type Option,
  type OptionListDefinition,
  type OptionListRef,
  type OptionListSave,
  type OptionUsers,
  optionListDefinition,
  optionLists,
  paletteList,
  stageCategories,
  stagesList,
  type UserOptionList,
  type UserOptionListDraft,
  type UserOptionListPatch,
  userListDefinition,
  type Written,
} from "@nextrole/shared";
import { type QueryClient, useQueries, useQuery } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { byTitle, dropRow, putRow } from "../api/cache";
import { apiRequest } from "../api/client";
import { loadFailure } from "../api/query-client";
import { userListsKey } from "../api/keys";
import { useUndoableMutation } from "../undo/undo";

const optionListsKey = ["option-lists"];

const stageCategoryWords = list(
  stageCategories.values.map((category) => copy.optionLists.fixed.stageCategories.sentence[category.value]),
  "or",
);

export function listDescription(definition: OptionListDefinition): string | undefined {
  if (definition.slug === stagesList.slug) return copy.optionLists.stages.description(stageCategoryWords);
  return isBuiltInList(definition.slug) ? definition.hint : copy.optionLists.sheet.description;
}

function listPath(definition: OptionListDefinition): string {
  return `/api/option-lists/${definition.slug}`;
}

export function optionListKey(definition: OptionListDefinition) {
  return [...optionListsKey, definition.slug];
}

export function useOptionList(definition: OptionListDefinition) {
  return useQuery({
    queryKey: optionListKey(definition),
    queryFn: () => apiRequest<Option[]>(listPath(definition)),
  });
}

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

export function useAddOption(definition: OptionListDefinition) {
  return useUndoableMutation({
    mutationFn: (name: string) => apiRequest<Written<Option>>(listPath(definition), { method: "POST", body: { name } }),
    cache: (queryClient, option) => putRow(queryClient, optionListKey(definition), option),
    refetch: [optionListsKey],
  });
}

export function useSaveOptionList(definition: OptionListDefinition) {
  return useUndoableMutation({
    mutationFn: (save: OptionListSave) => apiRequest<Written<Option[]>>(listPath(definition), { method: "PUT", body: save }),
    undoable: (save) => save.deleted.length > 0,
    toastLabel: (save) => (save.deleted.length > 0 ? undefined : null),
    cache: (queryClient, options) => queryClient.setQueryData(optionListKey(definition), options),
    refetch: "all",
  });
}

export interface OptionUsages extends OptionUsers {
  clearable: boolean;
}

export function fetchOptionUsages(definition: OptionListDefinition, optionId: string): Promise<OptionUsages> {
  return apiRequest<OptionUsages>(`${listPath(definition)}/${optionId}/usages`);
}


function useUserLists() {
  return useQuery({ queryKey: userListsKey, queryFn: () => apiRequest<UserOptionList[]>("/api/option-lists") });
}

function definitionOf(ref: OptionListRef, userLists: readonly UserOptionList[] | undefined): OptionListDefinition {
  if (isBuiltInList(ref)) return optionListDefinition(ref);
  return userListDefinition(userLists?.find((list) => list.id === ref) ?? { id: ref, title: "" });
}

export function useListDefinition(ref: OptionListRef): OptionListDefinition {
  const { data } = useUserLists();
  const found = isBuiltInList(ref) ? undefined : data?.find((list) => list.id === ref);
  return useMemo(() => definitionOf(ref, found && [found]), [ref, found]);
}

export function useListDefinitionOf(): (ref: OptionListRef) => OptionListDefinition {
  const { data } = useUserLists();
  return useCallback((ref: OptionListRef) => definitionOf(ref, data), [data]);
}

const putList = (queryClient: QueryClient, list: UserOptionList) => putRow(queryClient, userListsKey, list, (a, b) => byTitle(a.title, b.title));

export function useCreateList() {
  return useUndoableMutation({
    mutationFn: (draft: Partial<UserOptionListDraft> & Pick<UserOptionListDraft, "title">) =>
      apiRequest<Written<UserOptionList>>("/api/option-lists", { method: "POST", body: draft }),
    cache: putList,
    refetch: [userListsKey],
  });
}

export function useUpdateList() {
  return useUndoableMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UserOptionListPatch }) =>
      apiRequest<Written<UserOptionList>>(`/api/option-lists/${id}`, { method: "PATCH", body: patch }),
    toastLabel: () => null,
    cache: putList,
    refetch: [userListsKey],
  });
}

export function useDeleteList() {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<UserOptionList>>(`/api/option-lists/${id}`, { method: "DELETE" }),
    undoable: true,
    cache: (queryClient, list) => dropRow(queryClient, userListsKey, list.id),
    refetch: [userListsKey],
  });
}

interface ListDefinitions {
  definitions: OptionListDefinition[];
  userLists: Pick<ReturnType<typeof useUserLists>, "data" | "isSuccess" | "error" | "isFetching" | "refetch">;
}

export function useListDefinitions(): ListDefinitions {
  const { data, isSuccess, error, isFetching, refetch } = useUserLists();
  return useMemo(
    () => ({
      definitions: [...optionLists.filter((list) => !list.ownSection), ...(data ?? []).map(userListDefinition)].toSorted((a, b) =>
        a.title.localeCompare(b.title),
      ),
      userLists: { data, isSuccess, error, isFetching, refetch },
    }),
    [data, isSuccess, error, isFetching, refetch],
  );
}

export function useListChoices() {
  const { definitions, userLists } = useListDefinitions();
  const choices = useMemo(() => definitions.map((definition) => ({ value: definition.slug, label: definition.title })), [definitions]);
  return { choices, userLists };
}

export function useListTitle(): (ref: OptionListRef) => string {
  const userLists = useUserLists();
  const failed = loadFailure(userLists) !== null;
  return (ref) => {
    if (isBuiltInList(ref)) return optionListDefinition(ref).title;
    return userLists.data?.find((list) => list.id === ref)?.title ?? (failed ? copy.optionLists.picker.notLoaded : "");
  };
}
