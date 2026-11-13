import { type OptionListDefinition, optionListColorKey, type SettingsPatch } from "@jobtracker/shared";
import { useSettings, useUpdateSettings } from "../settings/api";
import { usePalette } from "./api";

export function useListColored(definition: OptionListDefinition): boolean {
  const settings = useSettings();
  if (definition.color === "own") return true;
  const values: Record<string, unknown> | undefined = settings.data;
  return values?.[optionListColorKey(definition.slug)] === true;
}

export function useSetListColored(definition: OptionListDefinition) {
  const update = useUpdateSettings();
  return (colored: boolean) => update.mutate({ [optionListColorKey(definition.slug)]: colored } as SettingsPatch);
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
