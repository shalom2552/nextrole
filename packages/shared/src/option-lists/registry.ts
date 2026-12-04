import { optionLists as copy } from "../copy/option-lists.js";
import { terms } from "../copy/terms.js";
import { type StageCategory, stageCategories } from "../fixed-lists.js";
import { defineSettings } from "../settings/define.js";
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
  hint: copy.hints.organizationKinds,
  labels: terms.organizationKind,
  color: "palette",
  owner: "organizations",
  extras: {},
});

export const contactKindsList = defineOptionList({
  slug: "contact-kinds",
  title: terms.contactKind.title.many,
  hint: copy.hints.contactKinds,
  labels: terms.contactKind,
  color: "palette",
  owner: "contacts",
  extras: {},
});

export const locationsList = defineOptionList({
  slug: "locations",
  title: terms.location.title.many,
  hint: copy.hints.locations,
  labels: terms.location,
  color: "palette",
  extras: {},
});

export const rolesList = defineOptionList({
  slug: "roles",
  title: terms.role.title.many,
  hint: copy.hints.roles,
  labels: terms.role,
  color: "palette",
  extras: {},
});

const openStageCategory: StageCategory = "open";

export const isOpenStage = (option: { extras: Record<string, unknown> }) => option.extras.category === openStageCategory;

export const closedStageCategories: readonly StageCategory[] = ["won", "lost"];

const closedCategories: ReadonlySet<unknown> = new Set(closedStageCategories);

export const isClosedStage = (option: { extras: Record<string, unknown> }) => closedCategories.has(option.extras.category);

export const stagesList = defineOptionList({
  slug: "stages",
  title: terms.stage.title.many,
  labels: terms.stage,
  color: "palette",
  colored: true,
  ownSection: true,
  initial: (options) => options.find(isOpenStage),
  rule: (options) => (options.some(isOpenStage) ? null : copy.stages.rule),
  pickerGroups: "category",
  extras: defineSettings({
    category: {
      kind: "select",
      label: copy.stages.categoryLabel,
      description: copy.stages.categoryDescription,
      options: stageCategories.values,
      default: "active",
    },
  }),
});

export const hiringRolesList = defineOptionList({
  slug: "hiring-roles",
  title: terms.hiringRole.title.many,
  hint: copy.hints.hiringRoles,
  labels: terms.hiringRole,
  color: "palette",
  owner: "applications",
  extras: {},
});

export const mediumsList = defineOptionList({
  slug: "mediums",
  title: terms.medium.title.many,
  hint: copy.hints.mediums,
  labels: terms.medium,
  color: "palette",
  owner: "interactions",
  extras: {},
});

export const optionLists = [
  paletteList,
  organizationKindsList,
  contactKindsList,
  locationsList,
  rolesList,
  stagesList,
  hiringRolesList,
  mediumsList,
] as const satisfies readonly OptionListDefinition[];

export type OptionListSlug = (typeof optionLists)[number]["slug"];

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

export function hasColorSwitch(definition: Pick<OptionListDefinition, "color" | "ownSection">): boolean {
  return definition.color === "palette" && !definition.ownSection;
}

type ColorSwitchList = Extract<(typeof optionLists)[number], { color: "palette"; ownSection?: undefined }>;

export const colorSwitchLists = optionLists.filter(hasColorSwitch) as ColorSwitchList[];

type CamelCase<S extends string> = S extends `${infer Head}-${infer Tail}` ? `${Head}${Capitalize<CamelCase<Tail>>}` : S;

export type OptionListColorKey = `${CamelCase<ColorSwitchList["slug"]>}Color`;

export function optionListColorKey(slug: string): OptionListColorKey | undefined {
  if (!colorSwitchLists.some((list) => list.slug === slug)) return undefined;
  return `${slug.replace(/-(.)/g, (_, letter: string) => letter.toUpperCase())}Color` as OptionListColorKey;
}
