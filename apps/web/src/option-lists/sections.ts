import { copy, type EntityType, shownTypes } from "@nextrole/shared";
import { KanbanSquare, ListIcon, LockIcon, type LucideIcon, PaletteIcon, SlidersHorizontalIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { SectionsNav } from "../components/Page";
import { builtInSlug, colorsSlug, fieldsBasePath, fieldsPagePath, fieldsSectionPath, listsSlug, stagesSlug } from "./paths";

const text = copy.optionLists;

export const fieldsSections = [
  { slug: listsSlug, label: text.sections.lists, icon: ListIcon },
  { slug: stagesSlug, label: text.sections.stages, icon: KanbanSquare },
  { slug: colorsSlug, label: text.sections.colors, icon: PaletteIcon },
  { slug: builtInSlug, label: text.sections.builtIn, icon: LockIcon },
] as const satisfies readonly { slug: string; label: string; icon: LucideIcon }[];

export type FieldsSection = (typeof fieldsSections)[number];

export const typeLinks = shownTypes.map((type) => ({ label: type.labels.title.many, to: fieldsPagePath(type.slug) }));

const [firstType] = shownTypes;

export interface FieldsContent {
  type: (type: EntityType) => () => ReactNode;
  section: (section: FieldsSection) => () => ReactNode;
}

export const fieldsNav = (content?: FieldsContent): SectionsNav => ({
  label: text.page.navLabel,
  items: [
    { label: text.sections.fields, icon: SlidersHorizontalIcon, to: typeLinks[0]?.to ?? fieldsBasePath, under: typeLinks.map((link) => link.to), content: content?.type(firstType) },
    ...fieldsSections.map((section) => ({ label: section.label, icon: section.icon, to: fieldsSectionPath(section.slug), content: content?.section(section) })),
  ],
});
