import {
  copy,
  isBuiltInList,
  type ChangeKind,
  type Noun,
  list,
  type Option,
  type OptionCreate,
  type OptionListDefinition,
  type OptionListRef,
  type OptionListSave,
  type OptionUsages,
  optionListColorKey,
  optionListDefinition,
  type OptionListSlug,
  optionLists,
  paletteList,
  type Said,
  type Settings,
  stageCategories,
  stagesList,
  type UserOptionList,
  type UserOptionListDraft,
  type UserOptionListPatch,
  userListDefinition,
  type Written,
} from "@nextrole/shared";
import { type QueryClient, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { byTitle, dropRow, putRow, swapOptionValues } from "../api/cache";
import { apiRequest } from "../api/client";
import { loadFailure } from "../api/query-client";
import { entitiesKey, userListsKey } from "../api/keys";
import { useSettings } from "../settings/api";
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

export interface OptionListRead {
  refetchOnMount?: boolean;
}

export function useOptionList(definition: OptionListDefinition, { refetchOnMount = true }: OptionListRead = {}) {
  return useQuery({
    queryKey: optionListKey(definition),
    queryFn: () => apiRequest<Option[]>(listPath(definition)),
    refetchOnMount,
  });
}

export function useOptionLists(definitions: readonly OptionListDefinition[], { refetchOnMount = true }: OptionListRead = {}) {
  return useQueries({
    queries: definitions.map((definition) => ({
      queryKey: optionListKey(definition),
      queryFn: () => apiRequest<Option[]>(listPath(definition)),
      refetchOnMount,
    })),
  });
}

export function usePalette(read: OptionListRead = {}) {
  return useOptionList(paletteList, read);
}

export function useAddOption(definition: OptionListDefinition) {
  return useUndoableMutation({
    mutationFn: (input: string | OptionCreate) => apiRequest<Written<Option>>(listPath(definition), { method: "POST", body: typeof input === "string" ? { name: input } : input }),
    said: { kind: "added", thing: definition.labels },
    cache: (queryClient, option) => putRow(queryClient, optionListKey(definition), option),
    refetch: [optionListKey(definition)],
  });
}

const sameOption = (a: Option, b: OptionListSave["options"][number]) => a.name === b.name && a.color === b.color && JSON.stringify(a.extras) === JSON.stringify(b.extras);

function onlyReorders(before: readonly Option[] | undefined, save: OptionListSave): boolean {
  if (!before || save.deleted.length > 0 || (save.cleared?.length ?? 0) > 0 || before.length !== save.options.length) return false;
  const byId = new Map(before.map((option) => [option.id, option]));
  return save.options.every((option) => {
    const was = option.id === undefined ? undefined : byId.get(option.id);
    return was !== undefined && sameOption(was, option);
  });
}

export type OptionListWrite = OptionListSave & { kind?: ChangeKind };

function savedAs(before: readonly Option[] | undefined, { kind, ...save }: OptionListWrite, thing: Noun): Said {
  if (kind === "changed") return { kind, thing };
  if (save.deleted.length > 0) return { kind: "deleted", thing, ...(save.deleted.length > 1 && { n: save.deleted.length }) };
  return onlyReorders(before, save) && before?.some((option, at) => option.id !== save.options[at]?.id) ? { kind: "reordered", thing } : { kind: "edited" };
}

export function useSaveOptionList(definition: OptionListDefinition) {
  const queryClient = useQueryClient();
  return useUndoableMutation({
    mutationFn: ({ kind: _, ...save }: OptionListWrite) => apiRequest<Written<Option[]>>(listPath(definition), { method: "PUT", body: save }),
    said: (save) => savedAs(queryClient.getQueryData<Option[]>(optionListKey(definition)), save, definition.labels),
    cache: (client, options, save) => {
      client.setQueryData(optionListKey(definition), options);
      swapOptionValues(client, entitiesKey, save.replacements, save.cleared ?? []);
    },
    refetch: (save) => (onlyReorders(queryClient.getQueryData<Option[]>(optionListKey(definition)), save) ? [optionListKey(definition)] : "all"),
  });
}

export function fetchOptionUsages(definition: OptionListDefinition, optionId: string): Promise<OptionUsages> {
  return apiRequest<OptionUsages>(`${listPath(definition)}/${optionId}/usages`);
}

function useUserLists() {
  return useQuery({ queryKey: userListsKey, queryFn: () => apiRequest<UserOptionList[]>("/api/option-lists") });
}

function builtInDefinition(slug: OptionListSlug, settings: Settings | undefined): OptionListDefinition {
  const definition = optionListDefinition(slug);
  const key = optionListColorKey(slug);
  return key !== undefined && settings?.[key] === true ? { ...definition, colored: true } : definition;
}

const unknownList = (ref: OptionListRef): UserOptionList => ({ id: ref, title: "", colored: false });

function definitionOf(ref: OptionListRef, userLists: readonly UserOptionList[] | undefined, settings: Settings | undefined): OptionListDefinition {
  if (isBuiltInList(ref)) return builtInDefinition(ref, settings);
  return userListDefinition(userLists?.find((list) => list.id === ref) ?? unknownList(ref));
}

export function useListDefinition(ref: OptionListRef): OptionListDefinition {
  const { data } = useUserLists();
  const settings = useSettings().data;
  const found = isBuiltInList(ref) ? undefined : data?.find((list) => list.id === ref);
  return useMemo(() => definitionOf(ref, found && [found], settings), [ref, found, settings]);
}

export function useListDefinitionOf(): (ref: OptionListRef) => OptionListDefinition {
  const { data } = useUserLists();
  const settings = useSettings().data;
  return useCallback((ref: OptionListRef) => definitionOf(ref, data, settings), [data, settings]);
}

export function useCurrentDefinition(definition: OptionListDefinition): OptionListDefinition {
  const { data } = useUserLists();
  const current = useListDefinition(definition.slug);
  return isBuiltInList(definition.slug) || data?.some((list) => list.id === definition.slug) ? current : definition;
}

const putList = (queryClient: QueryClient, list: UserOptionList) => putRow(queryClient, userListsKey, list, (a, b) => byTitle(a.title, b.title));

export function useCreateList() {
  return useUndoableMutation({
    mutationFn: (draft: Partial<UserOptionListDraft> & Pick<UserOptionListDraft, "title">) => apiRequest<Written<UserOptionList>>("/api/option-lists", { method: "POST", body: draft }),
    said: { kind: "added", thing: copy.terms.list },
    cache: putList,
    refetch: [userListsKey],
  });
}

export function useUpdateList() {
  return useUndoableMutation({
    mutationFn: ({ id, patch }: { id: string; patch: UserOptionListPatch }) => apiRequest<Written<UserOptionList>>(`/api/option-lists/${id}`, { method: "PATCH", body: patch }),
    said: { kind: "edited" },
    cache: putList,
    refetch: [userListsKey],
  });
}

export function useDeleteList() {
  return useUndoableMutation({
    mutationFn: (id: string) => apiRequest<Written<UserOptionList>>(`/api/option-lists/${id}`, { method: "DELETE" }),
    said: { kind: "deleted", thing: copy.terms.list },
    cache: (queryClient, list) => dropRow(queryClient, userListsKey, list.id),
    refetch: [userListsKey],
  });
}

interface ListDefinitions {
  definitions: OptionListDefinition[];
  userLists: Pick<ReturnType<typeof useUserLists>, "data" | "isSuccess" | "error" | "failureReason" | "isFetching" | "refetch">;
}

export function useListDefinitions(): ListDefinitions {
  const { data, isSuccess, error, failureReason, isFetching, refetch } = useUserLists();
  const settings = useSettings().data;
  return useMemo(
    () => ({
      definitions: [...optionLists.filter((list) => !list.ownSection).map((list) => builtInDefinition(list.slug, settings)), ...(data ?? []).map(userListDefinition)].toSorted((a, b) =>
        a.title.localeCompare(b.title),
      ),
      userLists: { data, isSuccess, error, failureReason, isFetching, refetch },
    }),
    [data, settings, isSuccess, error, failureReason, isFetching, refetch],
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
