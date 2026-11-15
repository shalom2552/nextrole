import { Settings } from "lucide-react";
import type { NavItem, PageRoute } from "../shell/nav";
import { SectionIndex } from "../components/SectionIndex";
import { type SettingsSectionLayout, settingsLayout } from "./layout";
import { SettingsPage, settingsBasePath, settingsNav, settingsSectionPath } from "./SettingsPage";

const sectionPage = (section: SettingsSectionLayout): PageRoute => ({
  path: settingsSectionPath(section),
  page: () => <SettingsPage section={section} />,
});
const [first, ...rest] = settingsLayout;

export const settingsNavItem: NavItem = {
  path: settingsBasePath,
  label: "Settings",
  icon: Settings,
  pages: [sectionPage(first), ...rest.map(sectionPage)],
  index: () => <SectionIndex title="Settings" nav={settingsNav} />,
};
