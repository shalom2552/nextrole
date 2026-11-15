import { type OptionListDefinition, optionListColorKey, type SettingsPatch } from "@jobtracker/shared";
import { useSettings, useUpdateSettings } from "../settings/api";
import { usePalette, useUpdateList } from "./api";
import { errorMessage } from "../api/client";

export function useListColored(definition: OptionListDefinition): boolean {
  const settings = useSettings();
  if (definition.color === "own") return true;
  if (definition.colored !== undefined) return definition.colored;
  const values: Record<string, unknown> | undefined = settings.data;
  return values?.[optionListColorKey(definition.slug)] === true;
}

// A user list keeps its switch on the list itself, a built-in one in settings.
export function useSetListColored(definition: OptionListDefinition) {
  const update = useUpdateSettings();
  const updateList = useUpdateList();
  return async (colored: boolean): Promise<string | null> => {
    try {
      if (definition.colored === undefined) await update.mutateAsync({ [optionListColorKey(definition.slug)]: colored } as SettingsPatch);
      else await updateList.mutateAsync({ id: definition.slug, patch: { colored } });
      return null;
    } catch (failure) {
      return errorMessage(failure);
    }
  };
}

export function useOptionHex(definition: OptionListDefinition): (color: string) => string | undefined {
  const palette = usePalette();
  const colored = useListColored(definition);
  return (color) => {
    if (!colored) return undefined;
    if (definition.color === "own") return color;
    return palette.data?.find((entry) => entry.id === color)?.color;
  };
}
