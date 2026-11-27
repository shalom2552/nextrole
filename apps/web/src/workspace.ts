import { BarChart3, CalendarDays, FileText, KanbanSquare, LayoutDashboard } from "lucide-react";
import { copy } from "@nextrole/shared";
import { PipelinePage, pipelinePath } from "./applications/PipelinePage";
import { DashboardPage } from "./dashboard/DashboardPage";
import type { NavItem } from "./shell/nav";

export const workspacePages: readonly NavItem[] = [
  { path: "/", label: copy.app.nav.dashboard, icon: LayoutDashboard, phoneTab: true, page: DashboardPage },
  { path: "/calendar", label: copy.app.nav.calendar, icon: CalendarDays, phoneTab: true },
  { path: pipelinePath, label: copy.app.nav.pipeline, icon: KanbanSquare, phoneTab: true, page: PipelinePage },
  { path: "/docs", label: copy.app.nav.docs, icon: FileText },
  { path: "/stats", label: copy.app.nav.stats, icon: BarChart3 },
];
