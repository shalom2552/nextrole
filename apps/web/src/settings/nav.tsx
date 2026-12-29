import { copy } from "@nextrole/shared";
import { Settings } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { type SettingsSectionLayout, settingsLayout, settingsSections } from "./layout";
import { settingsBasePath, settingsSectionPath } from "./paths";
import { settingsNav } from "./sections-nav";

const sectionPage = (section: SettingsSectionLayout): PageRoute => ({
  path: settingsSectionPath(section),
  load: () =>
    import("./SettingsPage").then(({ SettingsPage }) => () => <SettingsPage section={section} />),
});
const opensOn = settingsSections.general;

export const settingsNavItem: NavItem = {
  path: settingsBasePath,
  label: copy.app.nav.settings,
  icon: Settings,
  shortcut: ",",
  sections: settingsNav().items,
  pages: [sectionPage(opensOn), ...settingsLayout.filter((section) => section.id !== opensOn.id).map(sectionPage)],
};
