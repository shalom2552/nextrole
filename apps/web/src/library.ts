import { FileText, FolderOpen } from "lucide-react";
import { copy } from "@nextrole/shared";
import type { NavItem } from "./shell/nav";

export const libraryPages: readonly NavItem[] = [
  { path: "/docs", shortcut: "f", label: copy.app.nav.docs, icon: FileText },
  { path: "/projects", shortcut: "j", label: copy.app.nav.projects, icon: FolderOpen },
];
