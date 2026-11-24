import type { Noun } from "../copy/terms.js";
import type { SettingDefinitions } from "../settings/define.js";

export type ColorSource = "palette" | "own";

export interface OptionListDefinition<Slug extends string = string, Color extends ColorSource = ColorSource, Own extends true | undefined = true | undefined> {
  slug: Slug;
  title: string;
  hint?: string;
  labels: Noun;
  color: Color;
  owner?: string;
  extras: SettingDefinitions;
  colored?: boolean;
  ownSection?: Own;
  initial?: (options: readonly Option[]) => Option | undefined;
  rule?: (options: readonly OptionDraft[]) => string | null;
  pickerGroups?: string;
}

export function defineOptionList<const Slug extends string, const Color extends ColorSource, const Own extends true | undefined = undefined>(
  definition: OptionListDefinition<Slug, Color, Own>,
): OptionListDefinition<Slug, Color, Own> {
  return definition;
}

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

export interface OptionListSave {
  options: OptionDraft[];
  deleted: string[];
  replacements: Record<string, string>;
  cleared?: string[];
}

const byPosition = (a: Option, b: Option) => a.position - b.position;

export function initialOption(definition: OptionListDefinition, options: readonly Option[]): Option | undefined {
  return definition.initial?.(options.toSorted(byPosition));
}

export interface OptionGroup {
  value: string;
  label: string;
  options: Option[];
}

export function optionGroups(definition: OptionListDefinition, options: readonly Option[]): OptionGroup[] | null {
  const key = definition.pickerGroups;
  const extra = key === undefined ? undefined : definition.extras[key];
  if (key === undefined || extra?.kind !== "select") return null;
  const sorted = options.toSorted(byPosition);
  return extra.options.map(({ value, label }) => ({ value, label, options: sorted.filter((option) => option.extras[key] === value) }));
}
