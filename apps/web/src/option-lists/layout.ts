import { type OptionListDefinition, organizationTypesList, paletteList } from "@jobtracker/shared";

// Sections group lists by the entity that uses them (decisions D29).
export interface ListsSectionLayout {
  id: string;
  title: string;
  lists: readonly OptionListDefinition[];
}

export const listsLayout: readonly ListsSectionLayout[] = [
  { id: "organizations", title: "Organizations", lists: [organizationTypesList] },
  { id: "colors", title: "Colors", lists: [paletteList] },
];
