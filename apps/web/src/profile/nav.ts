import { copy } from "@nextrole/shared";
import { UserIcon } from "lucide-react";
import { settingsSections } from "../settings/layout";
import { settingsSectionPath } from "../settings/SettingsPage";
import type { NavItem } from "../shell/nav";

export const profileNavItem: NavItem = { path: settingsSectionPath(settingsSections.profile), label: copy.app.settings.profile.title, icon: UserIcon };
