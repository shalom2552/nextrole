import { copy } from "@nextrole/shared";
import { Settings } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { type SettingsSectionLayout, settingsLayout } from "./layout";
import { SettingsPage, settingsBasePath, settingsSectionPath } from "./SettingsPage";

const sectionPage = (section: SettingsSectionLayout): PageRoute => ({
  path: settingsSectionPath(section),
  page: () => <SettingsPage section={section} />,
});
const [first, ...rest] = settingsLayout;

export const settingsNavItem: NavItem = {
  path: settingsBasePath,
  label: copy.app.nav.settings,
  icon: Settings,
  pages: [sectionPage(first), ...rest.map(sectionPage)],
};
