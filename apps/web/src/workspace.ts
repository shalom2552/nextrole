import { BarChart3, CalendarDays, CalendarRange, KanbanSquare, LayoutDashboard, TargetIcon } from "lucide-react";
import { copy } from "@nextrole/shared";
import { pipelinePath } from "./applications/paths";
import { calendarPath } from "./calendar/paths";
import { plannerGoals, plannerPath } from "./planner/paths";
import type { NavItem } from "./shell/nav";

export const workspacePages: readonly NavItem[] = [
  { path: "/", shortcut: "d", label: copy.app.nav.dashboard, icon: LayoutDashboard, phoneTab: true, load: () => import("./dashboard/DashboardPage").then((page) => page.DashboardPage) },
  { path: calendarPath, shortcut: "w", label: copy.app.nav.calendar, icon: CalendarDays, phoneTab: true, load: () => import("./calendar/CalendarPage").then((page) => page.CalendarPage) },
  { path: pipelinePath, shortcut: "p", label: copy.app.nav.pipeline, icon: KanbanSquare, phoneTab: true, load: () => import("./applications/PipelinePage").then((page) => page.PipelinePage) },
  { path: "/stats", shortcut: "s", label: copy.app.nav.stats, icon: BarChart3 },
];

export const unlistedPages: readonly NavItem[] = [
  {
    path: plannerPath,
    shortcut: "e",
    belongsTo: calendarPath,
    label: copy.app.nav.planner,
    icon: CalendarRange,
    load: () => import("./planner/PlannerPage").then((page) => page.PlannerPage),
    sections: [{ label: copy.goals.title, icon: TargetIcon, to: plannerPath, search: plannerGoals }],
  },
];
