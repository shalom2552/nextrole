import type { SettingDefinitions } from "../settings/settings.js";

// "palette": each option picks a Palette color. "own": the list is the Palette, each option holds its hex.
export type ColorSource = "palette" | "own";

export interface OptionListLabels {
  singular: string;
  plural: string;
}

// `owner` is the slug of the entity type the list belongs to; a list with none is shared by every type.
// `colored` lists show each option in its Palette color; the rest show plain text and keep the stored color.
// `ownSection` lists have their own settings section, so they stay off the Lists index and custom field list choices.
export interface OptionListDefinition<Slug extends string = string, Color extends ColorSource = ColorSource> {
  slug: Slug;
  title: string;
  hint?: string;
  labels: OptionListLabels;
  color: Color;
  owner?: string;
  extras: SettingDefinitions;
  colored?: boolean;
  ownSection?: true;
}

export function defineOptionList<const Slug extends string, const Color extends ColorSource>(
  definition: OptionListDefinition<Slug, Color>,
): OptionListDefinition<Slug, Color> {
  return definition;
}

// `color` is a Palette color id, or the hex itself for the Palette (see ColorSource).
export interface Option {
  id: string;
  name: string;
  position: number;
  color: string;
  extras: Record<string, unknown>;
}

export interface OptionDraft {
  id?: string;
  name: string;
  color: string;
  extras: Record<string, unknown>;
}

// The whole list in its new order. Every existing option is either kept or named in `deleted`, so a save
// made before another option was added cannot drop it. `replacements` maps a deleted option still in use
// to the kept option its records move to. `cleared` lists deleted options whose records just lose them.
export interface OptionListSave {
  options: OptionDraft[];
  deleted: string[];
  replacements: Record<string, string>;
  cleared?: string[];
}
