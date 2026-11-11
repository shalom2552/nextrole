import { defineOptionList, type OptionListDefinition } from "./definition.js";

export const paletteList = defineOptionList({
  slug: "palette",
  title: "Palette",
  labels: { singular: "Colour", plural: "Colours" },
  description: "Every colour in the app comes from here. Change one and everything using it updates.",
  colour: "own",
  extras: {},
});

// A list joins with the ticket that builds its entity (decisions D28).
export const optionLists = [paletteList] as const satisfies readonly OptionListDefinition[];

export type OptionListSlug = (typeof optionLists)[number]["slug"];

export type OptionListParts<Part, Slug extends string = OptionListSlug> = { readonly [S in Slug]: Part };
