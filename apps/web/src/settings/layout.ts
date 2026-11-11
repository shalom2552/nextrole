import type { SettingKey } from "@jobtracker/shared";

export interface SettingsCardLayout {
  id: string;
  title: string;
  description?: string;
  keys: readonly SettingKey[];
}

export interface SettingsSectionLayout {
  id: string;
  title: string;
  description?: string;
  cards: readonly SettingsCardLayout[];
}

export const settingsLayout: readonly SettingsSectionLayout[] = [
  {
    id: "data",
    title: "Data",
    description: "What JobTracker keeps, and for how long.",
    cards: [
      {
        id: "undo-history",
        title: "Undo history",
        description: "Every change can be undone from its toast or with Ctrl+Z.",
        keys: ["journalRetentionDays"],
      },
    ],
  },
];
