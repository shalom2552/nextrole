import { SlidersHorizontalIcon } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { type EntityType, entityTypes } from "@jobtracker/shared";
import { FieldsPage, type FieldsSection, fieldsBasePath, fieldsSectionPath, fieldsSections, TypeFieldsPage } from "./FieldsPage";
import { fieldsPagePath } from "./usage";

// The Lists section also answers at /fields/lists/<list>, the same page with that list's sheet open, so opening one keeps the page mounted.
const sectionPath = (section: FieldsSection) => (section.slug === "lists" ? `${fieldsSectionPath(section)}/{-$slug}` : fieldsSectionPath(section));
const sectionPage = (section: FieldsSection): PageRoute => ({ path: sectionPath(section), page: () => <FieldsPage section={section} /> });
const typePage = (type: EntityType): PageRoute => ({ path: fieldsPagePath(type.slug), page: () => <TypeFieldsPage type={type} /> });
const [firstType, ...otherTypes] = entityTypes;

export const fieldsNavItem: NavItem = {
  path: fieldsBasePath, label: "Fields & lists",
  icon: SlidersHorizontalIcon, pages: [typePage(firstType), ...otherTypes.map(typePage), ...fieldsSections.map(sectionPage)],
};
