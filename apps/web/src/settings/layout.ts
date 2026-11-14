import type { SettingKey } from "@jobtracker/shared";
import { type LucideIcon, PaletteIcon } from "lucide-react";

export interface SettingsSectionLayout {
  id: string;
  title: string;
  icon: LucideIcon;
  keys: readonly SettingKey[];
}

export const settingsLayout: readonly [SettingsSectionLayout, ...SettingsSectionLayout[]] = [
  {
    id: "appearance",
    title: "Appearance",
    icon: PaletteIcon,
    keys: ["accentColor", "reduceMotion"],
  },
];
