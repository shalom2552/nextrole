import type { OptionListDefinition } from "@jobtracker/shared";
import { usePalette } from "./api";

export function isColored(definition: OptionListDefinition): boolean {
  return definition.color === "own" || definition.colored === true;
}

export function useOptionHex(definition: OptionListDefinition): (color: string) => string | undefined {
  const palette = usePalette();
  return (color) => {
    if (!isColored(definition)) return undefined;
    if (definition.color === "own") return color;
    return palette.data?.find((entry) => entry.id === color)?.color;
  };
}
