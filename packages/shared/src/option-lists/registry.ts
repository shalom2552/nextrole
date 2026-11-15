import { defineOptionList, type OptionListDefinition } from "./definition.js";

export const paletteList = defineOptionList({
  slug: "palette",
  title: "Palette",
  labels: { singular: "Color", plural: "Colors" },
  color: "own",
  extras: {},
});

export const organizationKindsList = defineOptionList({
  slug: "organization-kinds",
  title: "Organization kinds",
  hint: "Employers, agencies, communities, courses.",
  labels: { singular: "Organization kind", plural: "Organization kinds" },
  color: "palette",
  owner: "organizations",
  extras: {},
});

export const contactKindsList = defineOptionList({
  slug: "contact-kinds",
  title: "Contact kinds",
  hint: "Friends, recruiters, hiring managers.",
  labels: { singular: "Contact kind", plural: "Contact kinds" },
  color: "palette",
  owner: "contacts",
  extras: {},
});

export const contactMethodKindsList = defineOptionList({
  slug: "contact-method-kinds",
  title: "Contact methods",
  hint: "LinkedIn, WhatsApp, GitHub, a website.",
  labels: { singular: "Contact method", plural: "Contact methods" },
  color: "palette",
  owner: "contacts",
  extras: {},
});

export const companySizesList = defineOptionList({
  slug: "company-sizes",
  title: "Company sizes",
  hint: "Headcount ranges.",
  labels: { singular: "Company size", plural: "Company sizes" },
  color: "palette",
  owner: "organizations",
  extras: {},
});

export const industriesList = defineOptionList({
  slug: "industries",
  title: "Industries",
  hint: "Software, finance, healthcare.",
  labels: { singular: "Industry", plural: "Industries" },
  color: "palette",
  owner: "organizations",
  extras: {},
});

export const locationsList = defineOptionList({
  slug: "locations",
  title: "Locations",
  hint: "Cities, countries, or remote.",
  labels: { singular: "Location", plural: "Locations" },
  color: "palette",
  extras: {},
});

export const rolesList = defineOptionList({
  slug: "roles",
  title: "Roles",
  hint: "What a contact does at an organization.",
  labels: { singular: "Role", plural: "Roles" },
  color: "palette",
  extras: {},
});

// A list joins with the ticket that builds its entity.
export const optionLists = [
  paletteList,
  organizationKindsList,
  companySizesList,
  industriesList,
  locationsList,
  contactKindsList,
  contactMethodKindsList,
  rolesList,
] as const satisfies readonly OptionListDefinition[];

// Built-in users of a list that are not entity fields. `entityType` is the record type whose fields page covers it.
export const listUsersOutsideFields = [
  { list: rolesList.slug, label: "Contacts", field: "Organization role", entityType: "contacts" },
] as const satisfies readonly { list: string; label: string; field: string; entityType: string }[];

export type OptionListSlug = (typeof optionLists)[number]["slug"];

// A built-in list's slug, or a user list's id.
export type OptionListRef = OptionListSlug | (string & {});

export function isBuiltInList(ref: unknown): ref is OptionListSlug {
  return optionLists.some((list) => list.slug === ref);
}

export type OptionListParts<Part, Slug extends string = OptionListSlug> = { readonly [S in Slug]: Part };

export function optionListDefinition(slug: OptionListSlug): OptionListDefinition {
  const definition = optionLists.find((list) => list.slug === slug);
  if (!definition) throw new Error(`no option list ${slug}`);
  return definition;
}

type CamelCase<S extends string> = S extends `${infer Head}-${infer Tail}` ? `${Head}${Capitalize<CamelCase<Tail>>}` : S;

export type ColoredListSlug = Extract<(typeof optionLists)[number], { color: "palette" }>["slug"];

export type OptionListColorKey<Slug extends string = ColoredListSlug> = `${CamelCase<Slug>}Color`;

export function optionListColorKey<Slug extends string>(slug: Slug): OptionListColorKey<Slug> {
  return `${slug.replace(/-(.)/g, (_, letter: string) => letter.toUpperCase())}Color` as OptionListColorKey<Slug>;
}
