import { type EntityType, type OptionListDefinition, optionLists } from "@jobtracker/shared";

export interface ListsSection {
  id: string;
  title: string;
  lists: readonly OptionListDefinition[];
}

export function listsSections(types: readonly EntityType[]): ListsSection[] {
  const owned = types.flatMap((type) => {
    const lists = optionLists.filter((list) => list.owner === type.slug);
    return lists.length > 0 ? [{ id: type.slug, title: type.labels.plural, lists }] : [];
  });
  const shared = optionLists.filter((list) => list.color === "palette" && !list.owner);
  return shared.length > 0 ? [...owned, { id: "shared", title: "Shared lists", lists: shared }] : owned;
}
