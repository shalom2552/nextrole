import type { Option, OptionListDefinition, OptionListRef } from "@nextrole/shared";
import { useCallback } from "react";
import { type OptionListRead, useListDefinitionOf, usePalette } from "./api";

export function isColored(definition: OptionListDefinition): boolean {
  return definition.color === "own" || definition.colored === true;
}

function hexOf(definition: OptionListDefinition, color: string, palette: readonly Option[] | undefined): string | undefined {
  if (!isColored(definition)) return undefined;
  if (definition.color === "own") return color;
  return palette?.find((entry) => entry.id === color)?.color;
}

export function useOptionHex(definition: OptionListDefinition, read: OptionListRead = {}): (color: string) => string | undefined {
  const palette = usePalette(read);
  return (color) => hexOf(definition, color, palette.data);
}

export function useOptionColors(): (list: OptionListRef, color: string) => string | undefined {
  const definitionOf = useListDefinitionOf();
  const palette = usePalette().data;
  return useCallback((list: OptionListRef, color: string) => hexOf(definitionOf(list), color, palette), [definitionOf, palette]);
}
