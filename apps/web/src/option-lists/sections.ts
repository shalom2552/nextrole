import { type EntityType, type OptionListDefinition, optionListDefinition } from "@jobtracker/shared";

export interface ListsSection {
  id: string;
  title: string;
  lists: readonly OptionListDefinition[];
}

export function listsSections(types: readonly EntityType[]): ListsSection[] {
  return types.flatMap((type) => {
    const slugs = type.fields.flatMap((field) => (field.kind === "singleOption" || field.kind === "multiOption" ? [field.list] : []));
    const lists = [...new Set(slugs)].map(optionListDefinition);
    return lists.length > 0 ? [{ id: type.slug, title: type.labels.plural, lists }] : [];
  });
}
