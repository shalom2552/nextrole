import { type EntityType, type OptionListDefinition, optionListDefinition } from "@jobtracker/shared";

// One section per entity type on the Lists tab, with the lists its option fields pick from.
export interface ListsSection {
  id: string;
  title: string;
  lists: readonly OptionListDefinition[];
}

// Read from the registry, so a new type or option field shows up with no edit here. A list several types use shows
// in each of their sections; a type without option fields has none.
export function listsSections(types: readonly EntityType[]): ListsSection[] {
  return types.flatMap((type) => {
    const slugs = type.fields.flatMap((field) => (field.kind === "singleOption" || field.kind === "multiOption" ? [field.list] : []));
    const lists = [...new Set(slugs)].map(optionListDefinition);
    return lists.length > 0 ? [{ id: type.slug, title: type.labels.plural, lists }] : [];
  });
}
