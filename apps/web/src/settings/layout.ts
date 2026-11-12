import type { SettingKey } from "@jobtracker/shared";
import { DatabaseIcon, type LucideIcon } from "lucide-react";

export interface SettingsCardLayout {
  id: string;
  title: string;
  keys: readonly SettingKey[];
}

export interface SettingsSectionLayout {
  id: string;
  title: string;
  icon: LucideIcon;
  cards: readonly SettingsCardLayout[];
}

export const settingsLayout: readonly SettingsSectionLayout[] = [
  {
    id: "data",
    title: "Data",
    icon: DatabaseIcon,
    cards: [
      {
        id: "undo-history",
        title: "Undo history",
        keys: ["journalRetentionDays"],
      },
    ],
  },
];
