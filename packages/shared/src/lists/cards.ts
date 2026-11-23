import type { EntityType } from "../entity-types.js";
import { starterCardFields, starterFields } from "../fields/starter-fields.js";
import type { EntitySlug } from "../registry.js";
import { columnFields } from "./columns.js";
import type { ListField } from "./fields.js";

export interface CardSetup {
  choices: readonly ListField[];
  own: readonly string[];
  defaults: readonly string[];
}

function ownLines(type: EntityType, group: string | null): string[] {
  const keys = new Set([type.subtitleField ?? type.recordPage.facts[0], ...type.recordPage.facts]);
  keys.delete(group ?? undefined);
  keys.delete(type.titleField);
  return [...keys].flatMap((key) => key ?? []);
}

export function cardSetup(type: EntityType, fields: readonly ListField[], group: string | null, age?: string): CardSetup {
  const choices = columnFields(fields).filter((field) => field.key !== group && field.key !== age);
  const offered = new Set(choices.filter((field) => !field.title).map((field) => field.key));
  const own = ownLines(type, group).filter((key) => offered.has(key));
  const slug = type.slug as EntitySlug;
  const onCards = starterCardFields[slug] ?? [];
  const starters = new Set((starterFields[slug] ?? []).filter((field) => onCards.includes(field.key)).map((field) => field.label.toLowerCase()));
  const marked = choices.filter((field) => field.field?.custom && starters.has(field.label.toLowerCase())).map((field) => field.key);
  const byDefault = new Set([...own, ...marked]);
  return { choices, own, defaults: choices.filter((field) => byDefault.has(field.key)).map((field) => field.key) };
}

export function shownCardFields(cardFields: readonly string[] | null, setup: CardSetup): readonly string[] {
  if (cardFields === null) return setup.defaults;
  const picked = new Set(cardFields);
  return setup.choices.filter((field) => !field.title && picked.has(field.key)).map((field) => field.key);
}

export function isDefaultCardFields(cardFields: readonly string[] | null, setup: CardSetup): boolean {
  const shown = shownCardFields(cardFields, setup);
  return shown.length === setup.defaults.length && shown.every((key, index) => key === setup.defaults[index]);
}

export function toggleCardField(cardFields: readonly string[] | null, setup: CardSetup, key: string): readonly string[] | null {
  const shown = shownCardFields(cardFields, setup);
  const next = new Set(shown.includes(key) ? shown.filter((other) => other !== key) : [...shown, key]);
  const ordered = setup.choices.filter((field) => next.has(field.key)).map((field) => field.key);
  return isDefaultCardFields(ordered, setup) ? null : ordered;
}
