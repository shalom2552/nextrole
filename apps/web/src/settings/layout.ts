import { copy, type SettingKey } from "@nextrole/shared";
import { type LucideIcon, SettingsIcon } from "lucide-react";

export interface SettingsGroupLayout {
  title?: string;
  description?: string;
  keys: readonly [SettingKey, ...SettingKey[]];
}

export interface SettingsSectionLayout {
  id: string;
  title: string;
  description?: string;
  icon: LucideIcon;
  groups: readonly [SettingsGroupLayout, ...SettingsGroupLayout[]];
}

export const settingsLayout: readonly [SettingsSectionLayout, ...SettingsSectionLayout[]] = [
  {
    id: "general",
    title: copy.app.settings.general,
    icon: SettingsIcon,
    groups: [
      { title: copy.app.settings.appearance, keys: ["accentColor", "reduceMotion"] },
      { title: copy.app.settings.pipeline, keys: ["stageGraceMinutes", "quietDays"] },
    ],
  },
];
