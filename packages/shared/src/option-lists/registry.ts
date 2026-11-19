import { terms } from "../copy/terms.js";
import { type StageCategory, stageCategories } from "../fixed-lists.js";
import { defineSettings } from "../settings/settings.js";
import { defineOptionList, type OptionListDefinition } from "./definition.js";

export const paletteList = defineOptionList({
  slug: "palette",
  title: terms.palette.title,
  labels: terms.color,
  color: "own",
  ownSection: true,
  extras: {},
});

export const organizationKindsList = defineOptionList({
  slug: "organization-kinds",
  title: terms.organizationKind.title.many,
  hint: "Employers, agencies, communities, courses.",
  labels: terms.organizationKind,
  color: "palette",
  owner: "organizations",
  extras: {},
});

export const contactKindsList = defineOptionList({
  slug: "contact-kinds",
  title: terms.contactKind.title.many,
  hint: "Recruiters, hiring managers, friends.",
  labels: terms.contactKind,
  color: "palette",
  owner: "contacts",
  extras: {},
});

export const locationsList = defineOptionList({
  slug: "locations",
  title: terms.location.title.many,
  hint: "Cities, countries, or remote.",
  labels: terms.location,
  color: "palette",
  extras: {},
});

export const rolesList = defineOptionList({
  slug: "roles",
  title: terms.role.title.many,
  hint: "What a Contact does at an Organization, or the job an Application is for.",
  labels: terms.role,
  color: "palette",
  extras: {},
});

const openCategory: StageCategory = "open";

const isOpen = (option: { extras: Record<string, unknown> }) => option.extras.category === openCategory;

// New Applications start in the first open Stage, so the list must always keep one.
export const stagesList = defineOptionList({
  slug: "stages",
  title: terms.stage.title.many,
  labels: terms.stage,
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

export const hiringRolesList = defineOptionList({
  slug: "hiring-roles",
  title: terms.hiringRole.title.many,
  hint: "What a Contact does in an Application.",
  labels: terms.hiringRole,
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
  hiringRolesList,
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
