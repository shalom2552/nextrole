import { type OptionListDefinition, paletteList } from "@jobtracker/shared";

// Sections group lists by the entity that uses them (decisions D29).
export interface ListsSectionLayout {
  id: string;
  title: string;
  lists: readonly OptionListDefinition[];
}

export const listsLayout: readonly ListsSectionLayout[] = [{ id: "colours", title: "Colours", lists: [paletteList] }];
