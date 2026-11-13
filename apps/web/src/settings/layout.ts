import type { SettingKey } from "@jobtracker/shared";
import { DatabaseIcon, type LucideIcon } from "lucide-react";

export interface SettingsSectionLayout {
  id: string;
  title: string;
  icon: LucideIcon;
  keys: readonly SettingKey[];
}

export const settingsLayout: readonly SettingsSectionLayout[] = [
  {
    id: "data",
    title: "Data",
    icon: DatabaseIcon,
    keys: ["journalRetentionDays"],
  },
];
