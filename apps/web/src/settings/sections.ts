import type { SettingKey } from "@jobtracker/shared";

export interface SettingsSection {
  title: string;
  keys: readonly SettingKey[];
}

// A feature adds its section here; each key's form field comes from its definition in @jobtracker/shared.
export const settingsSections: readonly SettingsSection[] = [];
