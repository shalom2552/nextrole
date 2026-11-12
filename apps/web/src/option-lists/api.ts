import { type Option, type OptionListDefinition, type OptionListSave, paletteList, type Written } from "@jobtracker/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "../api/client";
import { useUndoableMutation } from "../undo/undo";

const optionListsKey = ["option-lists"];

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
    onSuccess: () => queryClient.invalidateQueries(),
  });
}

export async function fetchOptionUsages(definition: OptionListDefinition, optionId: string): Promise<number> {
  const { count } = await apiRequest<{ count: number }>(`${listPath(definition)}/${optionId}/usages`);
  return count;
}
