import type { OptionListDefinition } from "@jobtracker/shared";
import { usePalette } from "./api";

// The hex an option shows: its Palette colour's, or its own for the Palette itself.
export function useOptionHex(definition: OptionListDefinition): (colour: string) => string | undefined {
  const palette = usePalette();
  return (colour) => {
    if (definition.colour === "own") return colour;
    return palette.data?.find((entry) => entry.id === colour)?.colour;
  };
}
