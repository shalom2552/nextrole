import { BarChart3, CalendarDays, KanbanSquare, LayoutDashboard } from "lucide-react";
import { copy } from "@nextrole/shared";
import { PipelinePage, pipelinePath } from "./applications/PipelinePage";
import { CalendarPage } from "./calendar/CalendarPage";
import { calendarPath } from "./calendar/paths";
import { DashboardPage } from "./dashboard/DashboardPage";
import type { NavItem } from "./shell/nav";

export const workspacePages: readonly NavItem[] = [
  { path: "/", shortcut: "d", label: copy.app.nav.dashboard, icon: LayoutDashboard, phoneTab: true, page: DashboardPage },
  { path: calendarPath, shortcut: "w", label: copy.app.nav.calendar, icon: CalendarDays, phoneTab: true, page: CalendarPage },
  { path: pipelinePath, shortcut: "p", label: copy.app.nav.pipeline, icon: KanbanSquare, phoneTab: true, page: PipelinePage },
  { path: "/stats", shortcut: "s", label: copy.app.nav.stats, icon: BarChart3 },
];
