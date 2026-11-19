import { BarChart3, CalendarDays, FileText, KanbanSquare, LayoutDashboard } from "lucide-react";
import { copy } from "@nextrole/shared";
import type { NavItem } from "./shell/nav";

export const workspacePages: readonly NavItem[] = [
  { path: "/", label: copy.app.nav.dashboard, icon: LayoutDashboard, phoneTab: true },
  { path: "/calendar", label: copy.app.nav.calendar, icon: CalendarDays, phoneTab: true },
  { path: "/pipeline", label: copy.app.nav.pipeline, icon: KanbanSquare, phoneTab: true },
  { path: "/docs", label: copy.app.nav.docs, icon: FileText },
  { path: "/stats", label: copy.app.nav.stats, icon: BarChart3 },
];
