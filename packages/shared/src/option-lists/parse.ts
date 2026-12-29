import { optionLists } from "../copy/option-lists.js";
import { isUuid } from "../ids.js";
import { cleanText, fail, isRecord, ok, type ParseResult, tooLong } from "../parse.js";
import { settingValueError } from "../settings/kinds.js";
import type { OptionDraft, OptionListDefinition, OptionListSave } from "./definition.js";

const { errors } = optionLists;

export const maxOptionNameLength = 80;

export const newColorHex = "#9ca3af";

const hexPattern = /^#[0-9a-f]{6}$/i;

class Invalid extends Error {}

function parseName(definition: OptionListDefinition, value: unknown): string {
  const name = typeof value === "string" ? cleanText(value) : "";
  if (!name) throw new Invalid(errors.nameRequired(definition.labels));
  if (name.length > maxOptionNameLength) throw new Invalid(tooLong(errors.namesLabel(definition.labels), maxOptionNameLength));
  return name;
}

function optionLabel(definition: OptionListDefinition, name: string): string {
  return errors.optionLabel(definition.labels, name);
}

function parseColor(definition: OptionListDefinition, name: string, value: unknown): string {
  const label = optionLabel(definition, name);
  if (definition.color === "own") {
    if (typeof value !== "string" || !hexPattern.test(value)) throw new Invalid(errors.hexColor(label));
    return value.toLowerCase();
  }
  if (!isUuid(value)) throw new Invalid(errors.paletteColor(label));
  return value;
}

function parseExtras(definition: OptionListDefinition, name: string, value: unknown): Record<string, unknown> {
  const label = optionLabel(definition, name);
  const extras = isRecord(value) ? value : {};
  for (const key of Object.keys(extras)) {
    if (!Object.hasOwn(definition.extras, key)) throw new Invalid(errors.unknownExtra(label, key));
  }
  for (const [key, extra] of Object.entries(definition.extras)) {
    const error = settingValueError(extra, extras[key]);
    if (error) throw new Invalid(errors.extra(label, error));
  }
  return extras;
}

function parseDraft(definition: OptionListDefinition, input: unknown): OptionDraft {
  if (!isRecord(input)) throw new Invalid(errors.notAList);
  if (input.id !== undefined && !isUuid(input.id)) throw new Invalid(errors.invalidId);
  const name = parseName(definition, input.name);
  const draft: OptionDraft = {
    name,
    color: parseColor(definition, name, input.color),
    extras: parseExtras(definition, name, input.extras),
  };
  return input.id === undefined ? draft : { id: input.id, ...draft };
}

function parseIds(input: unknown): string[] {
  if (!Array.isArray(input)) throw new Invalid(errors.notAList);
  if (!input.every(isUuid)) throw new Invalid(errors.invalidId);
  return input;
}

function parseSave(definition: OptionListDefinition, input: unknown): OptionListSave {
  if (!isRecord(input) || !Array.isArray(input.options) || !isRecord(input.replacements)) {
    throw new Invalid(errors.notAList);
  }
  const options = input.options.map((option) => parseDraft(definition, option));
  const deleted = parseIds(input.deleted);

  const ids = new Set<string>();
  const names = new Set<string>();
  for (const option of options) {
    if (option.id !== undefined) {
      if (ids.has(option.id)) throw new Invalid(errors.sameOptionTwice);
      ids.add(option.id);
    }
    const key = option.name.toLowerCase();
    if (names.has(key)) throw new Invalid(errors.duplicateName(definition.labels, option.name));
    names.add(key);
  }
  if (deleted.some((id) => ids.has(id))) throw new Invalid(errors.keptAndDeleted);

  const replacements: Record<string, string> = {};
  for (const [from, to] of Object.entries(input.replacements)) {
    if (!deleted.includes(from)) throw new Invalid(errors.replacedNotDeleted);
    if (!isUuid(to) || !ids.has(to)) throw new Invalid(errors.replacementNotKept);
    replacements[from] = to;
  }
  const cleared = input.cleared === undefined ? [] : parseIds(input.cleared);
  for (const id of cleared) {
    if (!deleted.includes(id)) throw new Invalid(errors.clearedNotDeleted);
    if (replacements[id]) throw new Invalid(errors.replacedAndCleared);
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

export function optionNameTaken(definition: OptionListDefinition, name: string): string {
  return errors.nameTaken(definition.labels, name);
}

export interface OptionCreate {
  name: string;
  color?: string | undefined;
  extras?: Record<string, unknown> | undefined;
}

export const namedOptions = (names: readonly string[]): OptionCreate[] => names.map((name) => ({ name }));

function parseUniqueName(definition: OptionListDefinition, input: unknown, taken: readonly string[]): string {
  const name = parseName(definition, isRecord(input) ? input.name : undefined);
  const lower = name.toLowerCase();
  if (taken.some((other) => other.toLowerCase() === lower)) throw new Invalid(optionNameTaken(definition, name));
  return name;
}

export function parseOptionName(definition: OptionListDefinition, input: unknown, taken: readonly string[] = []): ParseResult<string> {
  return attempt(() => parseUniqueName(definition, input, taken));
}

export function parseOptionCreate(definition: OptionListDefinition, input: unknown, taken: readonly string[] = []): ParseResult<OptionCreate> {
  return attempt(() => {
    const name = parseUniqueName(definition, input, taken);
    const color = isRecord(input) && input.color !== undefined ? parseColor(definition, name, input.color) : undefined;
    let extras: Record<string, unknown> | undefined;
    if (isRecord(input) && input.extras !== undefined) {
      if (!isRecord(input.extras)) throw new Invalid(errors.extrasNotObject(optionLabel(definition, name)));
      extras = parseExtras(definition, name, { ...extrasDefaults(definition), ...input.extras });
    }
    return { name, ...(color !== undefined && { color }), ...(extras !== undefined && { extras }) };
  });
}

export function nextColor(paletteIds: readonly string[], used: readonly string[]): string | undefined {
  const uses = new Map(paletteIds.map((id) => [id, 0]));
  for (const id of used) {
    const count = uses.get(id);
    if (count !== undefined) uses.set(id, count + 1);
  }
  let least: string | undefined;
  let fewest = Number.POSITIVE_INFINITY;
  for (const [id, count] of uses) {
    if (count < fewest) [least, fewest] = [id, count];
  }
  return least;
}

export function extrasDefaults(definition: OptionListDefinition): Record<string, unknown> {
  return Object.fromEntries(Object.entries(definition.extras).map(([key, extra]) => [key, extra.default]));
}

export interface OptionUsers {
  records: number;
  links: number;
  history: number;
  profile: boolean;
}

export interface OptionUsages extends OptionUsers {
  clearable: boolean;
}

export const isInUse = ({ records, links, history, profile }: OptionUsers) => profile || records + links + history > 0;
