import { PaintbrushIcon } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/AppShell";
import { CustomizePage, type CustomizeTab, customizeBasePath, customizeTabPath, customizeTabs } from "./CustomizePage";

const tabPage = (tab: CustomizeTab): PageRoute => ({ path: customizeTabPath(tab), page: () => <CustomizePage tab={tab} /> });
const [first, ...rest] = customizeTabs;

export const customizeNavItem: NavItem = { path: customizeBasePath, label: "Customize", icon: PaintbrushIcon, pages: [tabPage(first), ...rest.map(tabPage)] };
