import { type EntityType, type FieldDefinition, type OptionListDefinition, optionLists } from "@jobtracker/shared";

export interface FieldsSection {
  id: string;
  title: string;
  singular: string;
  fields: readonly FieldDefinition[];
  lists: readonly OptionListDefinition[];
}

export function fieldsSections(types: readonly EntityType[]): FieldsSection[] {
  return types.map((type) => ({
    id: type.slug,
    title: type.labels.plural,
    singular: type.labels.singular,
    fields: type.fields,
    lists: optionLists.filter((list) => list.owner === type.slug),
  }));
}

export function sharedLists(): OptionListDefinition[] {
  return optionLists.filter((list) => list.color === "palette" && !list.owner);
}
