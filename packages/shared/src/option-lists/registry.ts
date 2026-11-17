import { type StageCategory, stageCategories } from "../fixed-lists.js";
import { defineSettings } from "../settings/settings.js";
import { defineOptionList, type OptionListDefinition } from "./definition.js";

export const paletteList = defineOptionList({
  slug: "palette",
  title: "Palette",
  labels: { singular: "Color", plural: "Colors" },
  color: "own",
  ownSection: true,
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
  hint: "Recruiters, hiring managers, friends.",
  labels: { singular: "Contact kind", plural: "Contact kinds" },
  color: "palette",
  owner: "contacts",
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

const openCategory: StageCategory = "open";

const isOpen = (option: { extras: Record<string, unknown> }) => option.extras.category === openCategory;

// New Applications start in the first open Stage, so the list must always keep one.
export const stagesList = defineOptionList({
  slug: "stages",
  title: "Stages",
  labels: { singular: "Stage", plural: "Stages" },
  color: "palette",
  colored: true,
  ownSection: true,
  initial: (options) => options.find(isOpen),
  rule: (options) => (options.some(isOpen) ? null : "Keep at least one open stage."),
  pickerGroups: "category",
  extras: defineSettings({
    category: {
      kind: "select",
      label: "Category",
      description: "What the pipeline counts this stage as.",
      options: stageCategories.values,
      default: "active",
    },
  }),
});

export const workModesList = defineOptionList({
  slug: "work-modes",
  title: "Work modes",
  hint: "Onsite, hybrid, remote.",
  labels: { singular: "Work mode", plural: "Work modes" },
  color: "palette",
  owner: "applications",
  extras: {},
});

export const sourceChannelsList = defineOptionList({
  slug: "source-channels",
  title: "Source channels",
  hint: "Where an application came from.",
  labels: { singular: "Source channel", plural: "Source channels" },
  color: "palette",
  owner: "applications",
  extras: {},
});

export const hiringRolesList = defineOptionList({
  slug: "hiring-roles",
  title: "Hiring roles",
  hint: "What a contact does in an application.",
  labels: { singular: "Hiring role", plural: "Hiring roles" },
  color: "palette",
  owner: "applications",
  extras: {},
});

// A list joins with the ticket that builds its entity.
export const optionLists = [
  paletteList,
  organizationKindsList,
  contactKindsList,
  locationsList,
  rolesList,
  stagesList,
  workModesList,
  hiringRolesList,
  sourceChannelsList,
] as const satisfies readonly OptionListDefinition[];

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
