import { BarChart3, CalendarDays, FileText, KanbanSquare, LayoutDashboard } from "lucide-react";
import type { NavItem } from "./shell/AppShell";

export const workspacePages: readonly NavItem[] = [
  { path: "/", label: "Dashboard", icon: LayoutDashboard },
  { path: "/calendar", label: "Calendar", icon: CalendarDays },
  { path: "/pipeline", label: "Pipeline", icon: KanbanSquare },
  { path: "/docs", label: "Docs", icon: FileText },
  { path: "/stats", label: "Stats", icon: BarChart3 },
];
