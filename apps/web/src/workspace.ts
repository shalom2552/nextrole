import { BarChart3, CalendarDays, FileText, KanbanSquare, LayoutDashboard } from "lucide-react";
import type { NavItem } from "./shell/nav";

export const workspacePages: readonly NavItem[] = [
  { path: "/", label: "Dashboard", icon: LayoutDashboard, phoneTab: true },
  { path: "/calendar", label: "Calendar", icon: CalendarDays, phoneTab: true },
  { path: "/pipeline", label: "Pipeline", icon: KanbanSquare, phoneTab: true },
  { path: "/docs", label: "Docs", icon: FileText },
  { path: "/stats", label: "Stats", icon: BarChart3 },
];
