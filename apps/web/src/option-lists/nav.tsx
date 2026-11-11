import { ListIcon } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/AppShell";
import { ListsPage, type ListsTab, listsBasePath, listsTabPath, listsTabs } from "./ListsPage";

const tabPage = (tab: ListsTab): PageRoute => ({ path: listsTabPath(tab), page: () => <ListsPage tab={tab} /> });
const [first, ...rest] = listsTabs;

export const listsNavItem: NavItem = { path: listsBasePath, label: "Lists", icon: ListIcon, pages: [tabPage(first), ...rest.map(tabPage)] };
