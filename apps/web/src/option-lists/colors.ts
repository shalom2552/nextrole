import type { OptionListDefinition } from "@jobtracker/shared";
import { usePalette } from "./api";

// The hex an option shows: its Palette color's, or its own for the Palette itself.
export function useOptionHex(definition: OptionListDefinition): (color: string) => string | undefined {
  const palette = usePalette();
  return (color) => {
    if (definition.color === "own") return color;
    return palette.data?.find((entry) => entry.id === color)?.color;
  };
}
