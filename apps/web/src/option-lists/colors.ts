import { type Option, type OptionListDefinition, type OptionListRef, optionListColorKey } from "@nextrole/shared";
import { useCallback } from "react";
import { useUpdateSettings } from "../settings/api";
import { type OptionListRead, useListDefinitionOf, usePalette, useUpdateList } from "./api";

export function isColored(definition: OptionListDefinition): boolean {
  return definition.color === "own" || definition.colored === true;
}

function hexOf(definition: OptionListDefinition, color: string, palette: readonly Option[] | undefined): string | undefined {
  if (!isColored(definition)) return undefined;
  if (definition.color === "own") return color;
  return palette?.find((entry) => entry.id === color)?.color;
}

export function useOptionHex(definition: OptionListDefinition, read: OptionListRead = {}): (color: string) => string | undefined {
  const palette = usePalette(read).data;
  return useCallback((color: string) => hexOf(definition, color, palette), [definition, palette]);
}

export function useOptionColors(): (list: OptionListRef, color: string) => string | undefined {
  const definitionOf = useListDefinitionOf();
  const palette = usePalette().data;
  return useCallback((list: OptionListRef, color: string) => hexOf(definitionOf(list), color, palette), [definitionOf, palette]);
}

export function useSetListColored(definition: OptionListDefinition): (colored: boolean) => Promise<null> {
  const settings = useUpdateSettings();
  const list = useUpdateList();
  return async (colored) => {
    const key = optionListColorKey(definition.slug);
    if (key) await settings.mutateAsync({ [key]: colored });
    else await list.mutateAsync({ id: definition.slug, patch: { colored } });
    return null;
  };
}

export function usePaletteHex(): (id: string | null) => string | undefined {
  const palette = usePalette().data;
  return useCallback((id: string | null) => (id === null ? undefined : palette?.find((entry) => entry.id === id)?.color), [palette]);
}
