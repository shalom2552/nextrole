import type { SettingDefinitions } from "../settings/settings.js";

// "palette": each option picks a Palette colour. "own": the list is the Palette, each option holds its hex.
export type ColourSource = "palette" | "own";

export interface OptionListLabels {
  singular: string;
  plural: string;
}

export interface OptionListDefinition<Slug extends string = string> {
  slug: Slug;
  title: string;
  labels: OptionListLabels;
  description: string;
  colour: ColourSource;
  extras: SettingDefinitions;
}

export function defineOptionList<const Slug extends string>(definition: OptionListDefinition<Slug>): OptionListDefinition<Slug> {
  return definition;
}

// `colour` is a Palette colour id, or the hex itself for the Palette (see ColourSource).
export interface Option {
  id: string;
  name: string;
  position: number;
  colour: string;
  extras: Record<string, unknown>;
}

export interface OptionDraft {
  id?: string;
  name: string;
  colour: string;
  extras: Record<string, unknown>;
}

// The whole list in its new order. Every existing option is either kept or named in `deleted`, so a save
// made before another option was added cannot drop it. `replacements` maps a deleted option still in use
// to the kept option its records move to.
export interface OptionListSave {
  options: OptionDraft[];
  deleted: string[];
  replacements: Record<string, string>;
}
