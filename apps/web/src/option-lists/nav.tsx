import { SlidersHorizontalIcon } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { copy, type EntityType, entityTypes } from "@nextrole/shared";
import { FieldsPage, type FieldsSection, fieldsSections, TypeFieldsPage } from "./FieldsPage";
import { fieldsBasePath, fieldsPagePath, fieldsSectionPath, listsSlug } from "./paths";

// The Lists section also answers at /fields/lists/<list>, the same page with that list's sheet open, so opening one keeps the page mounted.
const sectionPath = (section: FieldsSection) => (section.slug === listsSlug ? `${fieldsSectionPath(section.slug)}/{-$slug}` : fieldsSectionPath(section.slug));
const sectionPage = (section: FieldsSection): PageRoute => ({ path: sectionPath(section), page: () => <FieldsPage section={section} /> });
// A record type's fields page also answers at /fields/<type>/<field>, with that field's sheet open, the same way.
const typePage = (type: EntityType): PageRoute => ({ path: `${fieldsPagePath(type.slug)}/{-$field}`, page: () => <TypeFieldsPage type={type} /> });
const [firstType, ...otherTypes] = entityTypes;

export const fieldsNavItem: NavItem = {
  path: fieldsBasePath, label: copy.optionLists.page.title,
  icon: SlidersHorizontalIcon, pages: [typePage(firstType), ...otherTypes.map(typePage), ...fieldsSections.map(sectionPage)],
};
