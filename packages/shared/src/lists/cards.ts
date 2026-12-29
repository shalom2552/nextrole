import type { EntityType } from "../entity-types.js";
import type { ResolvedEntityType } from "../fields/custom-fields.js";
import { columnFields } from "./columns.js";
import { isSameKeys, toggleKey } from "./keys.js";
import { boardFields, type ListField, listFieldsOf } from "./fields.js";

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

function onCardsByDefault(type: EntityType, field: ListField): boolean {
  const custom = field.field?.custom;
  if (custom) return custom.showOnCards;
  return ownLines(type, null).includes(field.key) || (type.list?.cardFields ?? []).includes(field.key);
}

export function cardSetup(type: EntityType, fields: readonly ListField[], group: string | null, age?: string): CardSetup {
  const choices = columnFields(fields).filter((field) => field.key !== group && field.key !== age);
  const lineKeys = new Set(choices.filter((field) => !field.title).map((field) => field.key));
  const own = ownLines(type, group).filter((key) => lineKeys.has(key));
  const defaults = choices.filter((field) => !field.title && onCardsByDefault(type, field)).map((field) => field.key);
  return { choices, own, defaults };
}

export interface FieldsOnCards {
  canBeLine: ReadonlySet<string>;
  byDefault: ReadonlySet<string>;
}

export function fieldsOnCards(type: ResolvedEntityType, age?: string): FieldsOnCards {
  const fields = listFieldsOf(type);
  const boards = boardFields(fields);
  const onSomeBoard = columnFields(fields).filter((field) => field.key !== age && boards.some((board) => board.key !== field.key));
  const keys = (shown: readonly ListField[]) => new Set(shown.map((field) => field.key));
  return {
    canBeLine: keys(onSomeBoard.filter((field) => !field.title)),
    byDefault: keys(onSomeBoard.filter((field) => field.title || onCardsByDefault(type, field))),
  };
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
  const ordered = toggleKey(
    shownCardFields(cardFields, setup),
    setup.choices.map((field) => field.key),
    key,
  );
  return isDefaultCardFields(ordered, setup) ? null : ordered;
}
