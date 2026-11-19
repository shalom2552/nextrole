import { isUuid } from "../ids.js";
import { cleanText, fail, isRecord, ok, type ParseResult, tooLong } from "../parse.js";
import { settingValueError } from "../settings/kinds.js";
import type { OptionDraft, OptionListDefinition, OptionListSave } from "./definition.js";

export const maxOptionNameLength = 80;

// The color a new Palette color starts with, until the user picks one.
export const newColorHex = "#9ca3af";

const hexPattern = /^#[0-9a-f]{6}$/i;

class Invalid extends Error {}

function parseName(definition: OptionListDefinition, value: unknown): string {
  const name = typeof value === "string" ? cleanText(value) : "";
  const singular = definition.labels.singular.toLowerCase();
  if (!name) throw new Invalid(`Every ${singular} needs a name.`);
  if (name.length > maxOptionNameLength) throw new Invalid(tooLong(`${definition.labels.singular} names`, maxOptionNameLength));
  return name;
}

function optionLabel(definition: OptionListDefinition, name: string): string {
  return `${definition.labels.singular} “${name}”`;
}

function parseColor(definition: OptionListDefinition, name: string, value: unknown): string {
  const label = optionLabel(definition, name);
  if (definition.color === "own") {
    if (typeof value !== "string" || !hexPattern.test(value)) throw new Invalid(`${label} must be a hex color like #3b82f6.`);
    return value.toLowerCase();
  }
  if (!isUuid(value)) throw new Invalid(`${label} needs a color from the Palette.`);
  return value;
}

function parseExtras(definition: OptionListDefinition, name: string, value: unknown): Record<string, unknown> {
  const label = optionLabel(definition, name);
  const extras = isRecord(value) ? value : {};
  for (const key of Object.keys(extras)) {
    if (!Object.hasOwn(definition.extras, key)) throw new Invalid(`${label}: unknown field ${key}.`);
  }
  for (const [key, extra] of Object.entries(definition.extras)) {
    const error = settingValueError(extra, extras[key]);
    if (error) throw new Invalid(`${label}: ${error}`);
  }
  return extras;
}

function parseDraft(definition: OptionListDefinition, input: unknown): OptionDraft {
  if (!isRecord(input)) throw new Invalid("The list must be a list of options.");
  if (input.id !== undefined && !isUuid(input.id)) throw new Invalid("The list has an option with an invalid id.");
  const name = parseName(definition, input.name);
  const draft: OptionDraft = {
    name,
    color: parseColor(definition, name, input.color),
    extras: parseExtras(definition, name, input.extras),
  };
  return input.id === undefined ? draft : { id: input.id, ...draft };
}

function parseIds(input: unknown): string[] {
  if (!Array.isArray(input)) throw new Invalid("The list must be a list of options.");
  if (!input.every(isUuid)) throw new Invalid("The list has an option with an invalid id.");
  return input;
}

function parseSave(definition: OptionListDefinition, input: unknown): OptionListSave {
  if (!isRecord(input) || !Array.isArray(input.options) || !isRecord(input.replacements)) {
    throw new Invalid("The list must be a list of options.");
  }
  const options = input.options.map((option) => parseDraft(definition, option));
  const deleted = parseIds(input.deleted);

  const ids = new Set<string>();
  const names = new Set<string>();
  for (const option of options) {
    if (option.id !== undefined) {
      if (ids.has(option.id)) throw new Invalid("The list has the same option twice.");
      ids.add(option.id);
    }
    const key = option.name.toLowerCase();
    if (names.has(key)) throw new Invalid(`There are two ${definition.labels.plural.toLowerCase()} named “${key}”.`);
    names.add(key);
  }
  if (deleted.some((id) => ids.has(id))) throw new Invalid("An option can't both stay and be deleted.");

  const replacements: Record<string, string> = {};
  for (const [from, to] of Object.entries(input.replacements)) {
    if (!deleted.includes(from)) throw new Invalid("Only a deleted option can be replaced.");
    if (!isUuid(to) || !ids.has(to)) throw new Invalid("A replacement must be an option that stays.");
    replacements[from] = to;
  }
  const cleared = input.cleared === undefined ? [] : parseIds(input.cleared);
  for (const id of cleared) {
    if (!deleted.includes(id)) throw new Invalid("Only a deleted option can be cleared.");
    if (replacements[id]) throw new Invalid("An option is either replaced or cleared.");
  }
  const broken = definition.rule?.(options);
  if (broken) throw new Invalid(broken);
  return cleared.length > 0 ? { options, deleted, replacements, cleared } : { options, deleted, replacements };
}

function attempt<T>(parse: () => T): ParseResult<T> {
  try {
    return ok(parse());
  } catch (error) {
    if (error instanceof Invalid) return fail(error.message);
    throw error;
  }
}

export function parseOptionListSave(definition: OptionListDefinition, input: unknown): ParseResult<OptionListSave> {
  return attempt(() => parseSave(definition, input));
}

const article = (word: string) => (/^[aeiou]/i.test(word) ? "An" : "A");

// Names match without case, as the api's unique index on lower(name) does.
export function optionNameTaken(definition: OptionListDefinition, name: string): string {
  const singular = definition.labels.singular.toLowerCase();
  return `${article(singular)} ${singular} named “${name}” exists.`;
}

// A new option's name; `taken` holds the names the list already has, when known.
export function parseOptionName(definition: OptionListDefinition, input: unknown, taken: readonly string[] = []): ParseResult<string> {
  return attempt(() => {
    const name = parseName(definition, isRecord(input) ? input.name : undefined);
    const lower = name.toLowerCase();
    if (taken.some((other) => other.toLowerCase() === lower)) throw new Invalid(optionNameTaken(definition, name));
    return name;
  });
}

export function nextColor(paletteIds: readonly string[], optionCount: number): string | undefined {
  return paletteIds[optionCount % paletteIds.length];
}

export function extrasDefaults(definition: OptionListDefinition): Record<string, unknown> {
  return Object.fromEntries(Object.entries(definition.extras).map(([key, extra]) => [key, extra.default]));
}

export function countText(count: number, labels: { singular: string; plural: string }): string {
  return `${count} ${(count === 1 ? labels.singular : labels.plural).toLowerCase()}`;
}

export function usageText(count: number): string {
  return countText(count, { singular: "record", plural: "records" });
}

// Records hold an option in a field; a link holds it as its role. One list can serve both (Roles).
export interface OptionUsers {
  records: number;
  links: number;
}

export function optionUsersText({ records, links }: OptionUsers): string {
  const named = [records > 0 || links === 0 ? usageText(records) : "", links > 0 ? countText(links, { singular: "link", plural: "links" }) : ""];
  return named.filter(Boolean).join(" and ");
}
