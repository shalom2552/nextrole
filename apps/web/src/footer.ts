import { archiveNavItem } from "./archive/nav";
import { fieldsNavItem } from "./option-lists/nav";
import { settingsNavItem } from "./settings/nav";
import type { NavItem } from "./shell/nav";

export const footerPages: readonly NavItem[] = [archiveNavItem, fieldsNavItem, settingsNavItem];
