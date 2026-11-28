import { copy } from "@nextrole/shared";
import { Settings } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { type SettingsSectionLayout, settingsLayout, settingsSections } from "./layout";
import { SettingsPage, settingsBasePath, settingsSectionPath } from "./SettingsPage";

const sectionPage = (section: SettingsSectionLayout): PageRoute => ({
  path: settingsSectionPath(section),
  page: () => <SettingsPage section={section} />,
});
const opensOn = settingsSections.general;

export const settingsNavItem: NavItem = {
  path: settingsBasePath,
  label: copy.app.nav.settings,
  icon: Settings,
  pages: [sectionPage(opensOn), ...settingsLayout.filter((section) => section.id !== opensOn.id).map(sectionPage)],
};
