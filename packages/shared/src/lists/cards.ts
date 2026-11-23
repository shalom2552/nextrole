import type { EntityType } from "../entity-types.js";
import { starterFields } from "../fields/starter-fields.js";
import type { EntitySlug } from "../registry.js";
import { columnFields } from "./columns.js";
import { isSameKeys, toggleKey } from "./keys.js";
import type { ListField } from "./fields.js";

export interface CardSetup {
  choices: readonly ListField[];
  own: readonly string[];
  defaults: readonly string[];
}

function ownLines(type: EntityType, group: string | null): string[] {
  const keys = new Set([type.subtitleField ?? type.recordPage.facts[0], ...type.recordPage.facts, ...(type.recordPage.switches ?? [])]);
  keys.delete(group ?? undefined);
  keys.delete(type.titleField);
  return [...keys].flatMap((key) => key ?? []);
}

export function cardSetup(type: EntityType, fields: readonly ListField[], group: string | null, age?: string): CardSetup {
  const choices = columnFields(fields).filter((field) => field.key !== group && field.key !== age);
  const offered = new Set(choices.filter((field) => !field.title).map((field) => field.key));
  const own = ownLines(type, group).filter((key) => offered.has(key));
  const wanted = type.list?.cardFields ?? [];
  const starters = new Set((starterFields[type.slug as EntitySlug] ?? []).filter((field) => wanted.includes(field.key)).map((field) => field.label.toLowerCase()));
  const byDefault = (field: ListField) =>
    own.includes(field.key) || (field.field?.custom ? starters.has(field.label.toLowerCase()) : offered.has(field.key) && wanted.includes(field.key));
  return { choices, own, defaults: choices.filter(byDefault).map((field) => field.key) };
}

export function shownCardFields(cardFields: readonly string[] | null, setup: CardSetup): readonly string[] {
  if (cardFields === null) return setup.defaults;
  const picked = new Set(cardFields);
  return setup.choices.filter((field) => !field.title && picked.has(field.key)).map((field) => field.key);
}

export function isDefaultCardFields(cardFields: readonly string[] | null, setup: CardSetup): boolean {
  return isSameKeys(shownCardFields(cardFields, setup), setup.defaults);
}

export function toggleCardField(cardFields: readonly string[] | null, setup: CardSetup, key: string): readonly string[] | null {
  const ordered = toggleKey(shownCardFields(cardFields, setup), setup.choices.map((field) => field.key), key);
  return isDefaultCardFields(ordered, setup) ? null : ordered;
}
