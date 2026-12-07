import { copy } from "@nextrole/shared";
import { Settings } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { type SettingsSectionLayout, settingsLayout, settingsSections } from "./layout";
import { SettingsPage, SettingsSection, settingsBasePath, settingsSectionPath } from "./SettingsPage";

const settingsNav = {
  label: copy.app.settings.sectionsLabel,
  items: settingsLayout.map((section) => ({
    label: section.title,
    icon: section.icon,
    to: settingsSectionPath(section),
    shortcut: section.shortcut,
    parts: section.parts,
    content: () => <SettingsSection section={section} />,
  })),
};

const sectionPage = (section: SettingsSectionLayout): PageRoute => ({
  path: settingsSectionPath(section),
  page: () => <SettingsPage section={section} nav={settingsNav} />,
});
const opensOn = settingsSections.general;

export const settingsNavItem: NavItem = {
  path: settingsBasePath,
  label: copy.app.nav.settings,
  icon: Settings,
  shortcut: ",",
  sections: settingsNav.items,
  pages: [sectionPage(opensOn), ...settingsLayout.filter((section) => section.id !== opensOn.id).map(sectionPage)],
};
