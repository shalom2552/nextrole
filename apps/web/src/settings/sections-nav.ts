import { copy } from "@nextrole/shared";
import type { ReactNode } from "react";
import type { SectionsNav } from "../components/Page";
import { type SettingsSectionLayout, settingsLayout } from "./layout";
import { settingsSectionPath } from "./paths";

export const settingsNav = (content?: (section: SettingsSectionLayout) => () => ReactNode): SectionsNav => ({
  label: copy.app.settings.sectionsLabel,
  items: settingsLayout.map((section) => ({
    label: section.title,
    icon: section.icon,
    to: settingsSectionPath(section),
    shortcut: section.shortcut,
    parts: section.parts,
    content: content?.(section),
  })),
});
