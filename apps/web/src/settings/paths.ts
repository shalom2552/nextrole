import { type SettingsSectionLayout, settingsSections } from "./layout";

export const settingsBasePath = "/settings";

export function settingsSectionPath(section: SettingsSectionLayout): string {
  return `${settingsBasePath}/${section.id}`;
}

export const calendarSettingsPath = settingsSectionPath(settingsSections.calendar);
