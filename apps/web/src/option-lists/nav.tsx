import { copy, type EntityType, shownTypes } from "@nextrole/shared";
import { SlidersHorizontalIcon } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { fieldsBasePath, fieldsPagePath, fieldsSectionPath, listsSlug } from "./paths";
import { type FieldsSection, fieldsNav, fieldsSections } from "./sections";

const [firstType, ...otherTypes] = shownTypes;

const sectionPath = (section: FieldsSection) => (section.slug === listsSlug ? `${fieldsSectionPath(section.slug)}/{-$slug}` : fieldsSectionPath(section.slug));
const sectionPage = (section: FieldsSection): PageRoute => ({
  path: sectionPath(section),
  load: () =>
    import("./FieldsPage").then(({ FieldsPage }) => () => <FieldsPage section={section} />),
});
const typePage = (type: EntityType): PageRoute => ({
  path: `${fieldsPagePath(type.slug)}/{-$field}`,
  load: () =>
    import("./FieldsPage").then(({ TypeFieldsPage }) => () => <TypeFieldsPage type={type} />),
});
export const fieldsNavItem: NavItem = {
  path: fieldsBasePath,
  label: copy.app.nav.fields,
  icon: SlidersHorizontalIcon,
  sections: fieldsNav().items,
  pages: [typePage(firstType), ...otherTypes.map(typePage), ...fieldsSections.map(sectionPage)],
};
