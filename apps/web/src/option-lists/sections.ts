import { type OptionListDefinition, optionLists, paletteList } from "@jobtracker/shared";

// Every list but the Palette, which has its own tab. A new list shows up here with no edit.
export function listsTabLists(): OptionListDefinition[] {
  return optionLists.filter((list) => list.slug !== paletteList.slug);
}
