import { calendarSettingKeys, copy, goalActivities, goalNumberKey, goalOnKey, notificationToggleKeys, notificationTimeKeys, type SettingKey } from "@nextrole/shared";
import { BellIcon, CalendarDaysIcon, CircleHelpIcon, DatabaseIcon, KeyboardIcon, type LucideIcon, SettingsIcon, TargetIcon, UserIcon } from "lucide-react";
import type { PagePart } from "../components/PageNav";
import { themeIcons } from "../theme";
import type { OptionIcons } from "./controls/types";

export interface SettingsGroupLayout {
  title?: string;
  description?: string;
  keys: readonly [SettingKey, ...SettingKey[]];
  beside?: Partial<Record<SettingKey, SettingKey>>;
}

interface SectionBase<Id extends string> {
  id: Id;
  title: string;
  description?: string;
  icon: LucideIcon;
  shortcut?: string;
  parts?: readonly PagePart[];
}

export type SettingsSectionLayout<Id extends string = string> = SectionBase<Id> & { groups?: readonly [SettingsGroupLayout, ...SettingsGroupLayout[]] };

const section = <const Layout extends SettingsSectionLayout>(layout: Layout): Layout & SettingsSectionLayout<Layout["id"]> => layout;

export const shortcutsPart = "keyboard-shortcuts";

export const settingsLayout = [
  section({ id: "profile", title: copy.app.settings.profile.title, icon: UserIcon }),
  section({
    id: "general",
    title: copy.app.settings.general,
    icon: SettingsIcon,
    groups: [
      { title: copy.app.settings.appearance, keys: ["accentColor", "theme", "reduceMotion"] },
      { title: copy.app.settings.pipeline, keys: ["stageGraceMinutes", "quietDays"] },
    ],
  }),
  section({ id: "calendar", title: copy.app.settings.calendar.title, icon: CalendarDaysIcon, groups: [{ keys: calendarSettingKeys }] }),
  section({
    id: "goals",
    title: copy.app.settings.goals.title,
    description: copy.app.settings.goals.description,
    icon: TargetIcon,
    groups: [
      {
        keys: goalActivities.map(({ key }) => goalOnKey(key)) as [SettingKey, ...SettingKey[]],
        beside: Object.fromEntries(goalActivities.map(({ key }) => [goalOnKey(key), goalNumberKey(key)])),
      },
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
  section({ id: "data", title: copy.app.settings.data.title, icon: DatabaseIcon }),
  section({
    id: "help",
    title: copy.app.settings.help,
    icon: CircleHelpIcon,
    parts: [{ id: shortcutsPart, label: copy.app.settings.keyboardShortcuts, icon: KeyboardIcon, shortcut: "?" }],
  }),
] as const;

export const settingIcons: Partial<Record<SettingKey, OptionIcons>> = { theme: themeIcons };

type SettingsSectionId = (typeof settingsLayout)[number]["id"];

export type BodySectionId = Exclude<(typeof settingsLayout)[number], { groups: unknown }>["id"];

export const settingsSections = Object.fromEntries(settingsLayout.map((layout) => [layout.id, layout])) as Record<SettingsSectionId, SettingsSectionLayout>;
