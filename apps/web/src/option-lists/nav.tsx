import { SlidersHorizontalIcon } from "lucide-react";
import { SectionIndex } from "../components/SectionIndex";
import type { NavItem, PageRoute } from "../shell/nav";
import { FieldsPage, type FieldsSection, fieldsBasePath, fieldsNav, fieldsSectionPath, fieldsSections } from "./FieldsPage";

// The Lists section also answers at /fields/lists/<list>, the same page with that list's sheet open, so opening one keeps the page mounted.
const sectionPath = (section: FieldsSection) => (section.slug === "lists" ? `${fieldsSectionPath(section)}/{-$slug}` : fieldsSectionPath(section));
const sectionPage = (section: FieldsSection): PageRoute => ({ path: sectionPath(section), page: () => <FieldsPage section={section} /> });
const [first, ...rest] = fieldsSections;

export const fieldsNavItem: NavItem = {
  path: fieldsBasePath, label: "Fields & lists",
  icon: SlidersHorizontalIcon, pages: [sectionPage(first), ...rest.map(sectionPage)],
  index: () => <SectionIndex title="Fields & lists" nav={fieldsNav} />,
};
