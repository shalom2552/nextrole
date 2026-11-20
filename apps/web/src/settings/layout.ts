import { copy, type SettingKey } from "@nextrole/shared";
import { type LucideIcon, SettingsIcon } from "lucide-react";

export interface SettingsGroupLayout {
  // A section with one group leaves it untitled, as the section's own title names it.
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
    description: copy.app.settings.generalDescription,
    icon: SettingsIcon,
    groups: [
      { title: copy.app.settings.appearance, description: copy.app.settings.appearanceDescription, keys: ["accentColor", "reduceMotion"] },
      { title: copy.app.settings.pipeline, description: copy.app.settings.pipelineDescription, keys: ["stageGraceMinutes"] },
    ],
  },
];
