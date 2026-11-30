import { copy } from "../copy/index.js";
import { notificationToggleKeys, notificationToggles } from "../notifications/registry.js";
import { colorSwitchLists, type OptionListColorKey, optionListColorKey } from "../option-lists/registry.js";
import { type FieldsResult, failFields, isRecord } from "../parse.js";
import { type SettingDefinitions, type SettingsOf, type SettingsPatchOf, defineSettings } from "./define.js";
import { settingValueError, type BooleanSetting } from "./kinds.js";

export { defineSettings, type SettingDefinitions, type SettingsOf, type SettingsPatchOf } from "./define.js";

export function parseSettingsPatch<D extends SettingDefinitions>(definitions: D, input: unknown): FieldsResult<SettingsPatchOf<D>> {
  if (!isRecord(input)) return { ok: false, message: copy.app.settings.mustBeObject, errors: {} };
  const errors: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    const definition = Object.hasOwn(definitions, key) ? definitions[key] : undefined;
    const error = definition ? settingValueError(definition, value) : copy.app.settings.unknown(key);
    if (error) errors[key] = error;
  }
  return Object.keys(errors).length > 0 ? failFields(errors) : { ok: true, value: input as SettingsPatchOf<D> };
}

const notifications = copy.app.settings.notifications;

const generalSettings = defineSettings({
  theme: {
    kind: "select",
    label: copy.app.settings.theme.label,
    options: [
      { value: "dark", label: copy.app.settings.theme.dark },
      { value: "light", label: copy.app.settings.theme.light },
      { value: "system", label: copy.app.settings.theme.system },
    ],
    default: "system",
  },
  accentColor: {
    kind: "swatch",
    label: copy.app.settings.accentColor.label,
    swatches: [
      { value: "white", label: copy.app.settings.accentColor.white, color: { dark: "oklch(0.922 0 0)", light: "oklch(0.205 0 0)" } },
      { value: "blue", label: copy.app.settings.accentColor.blue, color: { dark: "oklch(0.7 0.14 255)", light: "oklch(0.54 0.14 255)" } },
      { value: "purple", label: copy.app.settings.accentColor.purple, color: { dark: "oklch(0.7 0.14 295)", light: "oklch(0.55 0.14 295)" } },
      { value: "pink", label: copy.app.settings.accentColor.pink, color: { dark: "oklch(0.74 0.14 350)", light: "oklch(0.55 0.14 350)" } },
      { value: "red", label: copy.app.settings.accentColor.red, color: { dark: "oklch(0.68 0.17 25)", light: "oklch(0.55 0.17 25)" } },
      { value: "orange", label: copy.app.settings.accentColor.orange, color: { dark: "oklch(0.76 0.15 55)", light: "oklch(0.55 0.13 55)" } },
      { value: "green", label: copy.app.settings.accentColor.green, color: { dark: "oklch(0.74 0.15 150)", light: "oklch(0.52 0.135 150)" } },
      { value: "teal", label: copy.app.settings.accentColor.teal, color: { dark: "oklch(0.76 0.11 190)", light: "oklch(0.52 0.085 190)" } },
    ],
    default: "white",
  },
  reduceMotion: {
    kind: "select",
    label: copy.app.settings.reduceMotion.label,
    options: [
      { value: "on", label: copy.app.settings.reduceMotion.on },
      { value: "off", label: copy.app.settings.reduceMotion.off },
      { value: "system", label: copy.app.settings.reduceMotion.system },
    ],
    default: "system",
  },
  stageGraceMinutes: {
    kind: "integer",
    label: copy.app.settings.stageGraceMinutes.label,
    description: copy.app.settings.stageGraceMinutes.description,
    unit: copy.app.settings.minutes,
    min: 0,
    max: 60,
    default: 5,
  },
  quietDays: {
    kind: "integer",
    label: copy.app.settings.quietDays.label,
    description: copy.app.settings.quietDays.description,
    unit: copy.common.days,
    min: 1,
    max: 60,
    default: 7,
  },
});

const notificationTimes = defineSettings({
  digestTime: { kind: "time", label: notifications.digestTime.label, default: "08:30" },
  reminderLead: {
    kind: "select",
    label: notifications.reminderLead.label,
    description: notifications.reminderLead.description,
    options: [
      { value: "15", label: notifications.reminderLead.minutes15 },
      { value: "30", label: notifications.reminderLead.minutes30 },
      { value: "60", label: notifications.reminderLead.hour1 },
      { value: "1440", label: notifications.reminderLead.day1 },
    ],
    default: "60",
  },
});

export const optionListColorSettings = Object.fromEntries(
  colorSwitchLists.map((list) => [optionListColorKey(list.slug), { kind: "boolean", label: copy.app.settings.listColor(list.title), default: false }]),
) as { [K in OptionListColorKey]: BooleanSetting };

export type KindSettings = SettingsOf<typeof generalSettings & typeof notificationTimes>;

export const settingDefinitions = defineSettings({ ...generalSettings, ...optionListColorSettings, ...notificationToggles, ...notificationTimes });

export const notificationTimeKeys = Object.keys(notificationTimes) as [keyof typeof notificationTimes, ...(keyof typeof notificationTimes)[]];

export const notificationSettingKeys = [...notificationToggleKeys, ...notificationTimeKeys];

export type Settings = SettingsOf<typeof settingDefinitions>;
export type SettingsPatch = SettingsPatchOf<typeof settingDefinitions>;
export type SettingKey = keyof Settings & string;

export const settingDefaults = Object.fromEntries(Object.entries(settingDefinitions).map(([key, definition]) => [key, definition.default])) as Settings;
