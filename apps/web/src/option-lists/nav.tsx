import { SlidersHorizontalIcon } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { copy, type EntityType, entityTypes } from "@nextrole/shared";
import { FieldsPage, type FieldsSection, fieldsSections, TypeFieldsPage } from "./FieldsPage";
import { fieldsBasePath, fieldsPagePath, fieldsSectionPath, listsSlug } from "./paths";

const sectionPath = (section: FieldsSection) => (section.slug === listsSlug ? `${fieldsSectionPath(section.slug)}/{-$slug}` : fieldsSectionPath(section.slug));
const sectionPage = (section: FieldsSection): PageRoute => ({ path: sectionPath(section), page: () => <FieldsPage section={section} /> });
const typePage = (type: EntityType): PageRoute => ({ path: `${fieldsPagePath(type.slug)}/{-$field}`, page: () => <TypeFieldsPage type={type} /> });
const [firstType, ...otherTypes] = entityTypes;

export const fieldsNavItem: NavItem = {
  path: fieldsBasePath, label: copy.optionLists.page.title,
  icon: SlidersHorizontalIcon, pages: [typePage(firstType), ...otherTypes.map(typePage), ...fieldsSections.map(sectionPage)],
};
