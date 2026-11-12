import { customizeNavItem } from "./option-lists/nav";
import { settingsNavItem } from "./settings/nav";
import type { NavItem } from "./shell/AppShell";

export const footerPages: readonly NavItem[] = [customizeNavItem, settingsNavItem];
