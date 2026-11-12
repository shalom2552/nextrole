import { SlidersHorizontalIcon } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { FieldsPage, type FieldsTab, fieldsBasePath, fieldsTabPath, fieldsTabs } from "./FieldsPage";

const tabPage = (tab: FieldsTab): PageRoute => ({ path: fieldsTabPath(tab), page: () => <FieldsPage tab={tab} /> });
const [first, ...rest] = fieldsTabs;

export const fieldsNavItem: NavItem = { path: fieldsBasePath, label: "Fields & lists", icon: SlidersHorizontalIcon, pages: [tabPage(first), ...rest.map(tabPage)] };
