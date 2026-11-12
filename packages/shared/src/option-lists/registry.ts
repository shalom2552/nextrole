import { defineOptionList, type OptionListDefinition } from "./definition.js";

export const paletteList = defineOptionList({
  slug: "palette",
  title: "Palette",
  labels: { singular: "Color", plural: "Colors" },
  color: "own",
  extras: {},
});

export const organizationTypesList = defineOptionList({
  slug: "organization-types",
  title: "Organization types",
  labels: { singular: "Organization type", plural: "Organization types" },
  color: "palette",
  extras: {},
});

export const locationsList = defineOptionList({
  slug: "locations",
  title: "Locations",
  labels: { singular: "Location", plural: "Locations" },
  color: "palette",
  extras: {},
});

// A list joins with the ticket that builds its entity.
export const optionLists = [paletteList, organizationTypesList, locationsList] as const satisfies readonly OptionListDefinition[];

export type OptionListSlug = (typeof optionLists)[number]["slug"];

export type OptionListParts<Part, Slug extends string = OptionListSlug> = { readonly [S in Slug]: Part };

export function optionListDefinition(slug: OptionListSlug): OptionListDefinition {
  const definition = optionLists.find((list) => list.slug === slug);
  if (!definition) throw new Error(`no option list ${slug}`);
  return definition;
}
