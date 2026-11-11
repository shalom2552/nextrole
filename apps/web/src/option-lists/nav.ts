import { ListIcon } from "lucide-react";
import type { NavItem } from "../shell/AppShell";
import { ListsPage } from "./ListsPage";

export const listsNavItem: NavItem = { path: "/lists", label: "Lists", icon: ListIcon, page: ListsPage };
