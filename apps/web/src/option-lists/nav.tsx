import { SlidersHorizontalIcon } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { copy, type EntityType, shownTypes } from "@nextrole/shared";
import { FieldsPage, type FieldsSection, fieldsSections, TypeFieldsPage, TypeSection, typeLinks } from "./FieldsPage";
import { fieldsBasePath, fieldsPagePath, fieldsSectionPath, listsSlug } from "./paths";

const text = copy.optionLists;

const [firstType, ...otherTypes] = shownTypes;

const fieldsNav = {
  label: text.page.navLabel,
  items: [
    { label: text.sections.fields, icon: SlidersHorizontalIcon, to: typeLinks[0]?.to ?? fieldsBasePath, under: typeLinks.map((link) => link.to), content: () => <TypeSection type={firstType} /> },
    ...fieldsSections.map((section) => ({ label: section.label, icon: section.icon, to: fieldsSectionPath(section.slug), content: section.content })),
  ],
};

const sectionPath = (section: FieldsSection) => (section.slug === listsSlug ? `${fieldsSectionPath(section.slug)}/{-$slug}` : fieldsSectionPath(section.slug));
const sectionPage = (section: FieldsSection): PageRoute => ({ path: sectionPath(section), page: () => <FieldsPage section={section} nav={fieldsNav} /> });
const typePage = (type: EntityType): PageRoute => ({ path: `${fieldsPagePath(type.slug)}/{-$field}`, page: () => <TypeFieldsPage type={type} nav={fieldsNav} /> });
export const fieldsNavItem: NavItem = {
  path: fieldsBasePath,
  label: copy.app.nav.fields,
  icon: SlidersHorizontalIcon,
  sections: fieldsNav.items,
  pages: [typePage(firstType), ...otherTypes.map(typePage), ...fieldsSections.map(sectionPage)],
};
