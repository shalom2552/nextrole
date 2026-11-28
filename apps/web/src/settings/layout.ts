import { copy, notificationToggleKeys, reminderTimeKeys, type SettingKey } from "@nextrole/shared";
import { BellIcon, type LucideIcon, SettingsIcon } from "lucide-react";
import { themeIcons } from "../theme";
import type { OptionIcons } from "./controls/types";

export interface SettingsGroupLayout {
  title?: string;
  description?: string;
  keys: readonly [SettingKey, ...SettingKey[]];
}

export interface SettingsSectionLayout<Id extends string = string> {
  id: Id;
  title: string;
  description?: string;
  icon: LucideIcon;
  groups: readonly [SettingsGroupLayout, ...SettingsGroupLayout[]];
}

const section = <const Id extends string>(layout: SettingsSectionLayout<Id>) => layout;

export const settingsLayout = [
  section({
    id: "general",
    title: copy.app.settings.general,
    icon: SettingsIcon,
    groups: [
      { title: copy.app.settings.appearance, keys: ["theme", "accentColor", "reduceMotion"] },
      { title: copy.app.settings.pipeline, keys: ["stageGraceMinutes", "quietDays"] },
    ],
  }),
  section({
    id: "reminders",
    title: copy.app.settings.reminders.title,
    icon: BellIcon,
    groups: [{ keys: notificationToggleKeys }, { keys: reminderTimeKeys }],
  }),
] as const;

export const settingIcons: Partial<Record<SettingKey, OptionIcons>> = { theme: themeIcons };

export type SettingsSectionId = (typeof settingsLayout)[number]["id"];

export const settingsSections = Object.fromEntries(settingsLayout.map((layout) => [layout.id, layout])) as Record<SettingsSectionId, SettingsSectionLayout>;
