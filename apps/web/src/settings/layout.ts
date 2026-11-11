import type { SettingKey } from "@jobtracker/shared";

export interface SettingsCardLayout {
  id: string;
  title: string;
  keys: readonly SettingKey[];
}

export interface SettingsSectionLayout {
  id: string;
  title: string;
  cards: readonly SettingsCardLayout[];
}

export const settingsLayout: readonly SettingsSectionLayout[] = [
  {
    id: "data",
    title: "Data",
    cards: [
      {
        id: "undo-history",
        title: "Undo history",
        keys: ["journalRetentionDays"],
      },
    ],
  },
];
