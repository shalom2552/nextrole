import { copy, notificationToggleKeys, notificationTimeKeys, type SettingKey } from "@nextrole/shared";
import { BellIcon, KeyboardIcon, type LucideIcon, SettingsIcon, UserIcon } from "lucide-react";
import type { ComponentType } from "react";
import { ShortcutsSection } from "../commands/ShortcutsSection";
import { ProfileSection } from "../profile/ProfileSection";
import { themeIcons } from "../theme";
import type { OptionIcons } from "./controls/types";

export interface SettingsGroupLayout {
  title?: string;
  description?: string;
  keys: readonly [SettingKey, ...SettingKey[]];
}

interface SectionBase<Id extends string> {
  id: Id;
  title: string;
  description?: string;
  icon: LucideIcon;
  key?: string;
}

export type SettingsSectionLayout<Id extends string = string> = SectionBase<Id> &
  ({ groups: readonly [SettingsGroupLayout, ...SettingsGroupLayout[]]; Body?: never } | { Body: ComponentType; groups?: never });

const section = <const Id extends string>(layout: SettingsSectionLayout<Id>) => layout;

export const settingsLayout = [
  section({ id: "profile", title: copy.app.settings.profile.title, icon: UserIcon, Body: ProfileSection }),
  section({
    id: "general",
    title: copy.app.settings.general,
    icon: SettingsIcon,
    groups: [
      { title: copy.app.settings.appearance, keys: ["accentColor", "theme", "reduceMotion"] },
      { title: copy.app.settings.pipeline, keys: ["stageGraceMinutes", "quietDays"] },
    ],
  }),
  section({
    id: "notifications",
    title: copy.app.settings.notifications.title,
    icon: BellIcon,
    groups: [
      { title: copy.app.settings.notifications.alerts, keys: notificationToggleKeys },
      { title: copy.app.settings.notifications.timing, keys: notificationTimeKeys },
    ],
  }),
  section({ id: "keyboard-shortcuts", title: copy.app.settings.keyboardShortcuts, icon: KeyboardIcon, key: "?", Body: ShortcutsSection }),
] as const;

export const settingIcons: Partial<Record<SettingKey, OptionIcons>> = { theme: themeIcons };

type SettingsSectionId = (typeof settingsLayout)[number]["id"];

export const settingsSections = Object.fromEntries(settingsLayout.map((layout) => [layout.id, layout])) as Record<SettingsSectionId, SettingsSectionLayout>;
