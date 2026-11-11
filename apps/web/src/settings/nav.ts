import { Settings } from "lucide-react";
import type { NavItem } from "../shell/AppShell";
import { SettingsPage } from "./SettingsPage";

export const settingsNavItem: NavItem = { path: "/settings", label: "Settings", icon: Settings, page: SettingsPage };
