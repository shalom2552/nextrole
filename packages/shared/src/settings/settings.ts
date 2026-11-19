import { type FieldsResult, failFields, isRecord } from "../parse.js";
import { type SettingDefinition, type SettingValue, settingValueError } from "./kinds.js";

export type SettingDefinitions = Readonly<Record<string, SettingDefinition>>;

export type SettingsOf<D extends SettingDefinitions> = { [K in keyof D]: SettingValue<D[K]> };

export type SettingsPatchOf<D extends SettingDefinitions> = Partial<SettingsOf<D>>;

export function defineSettings<const D extends SettingDefinitions>(definitions: D): D {
  for (const [key, definition] of Object.entries(definitions)) {
    const error = settingValueError(definition, definition.default);
    if (error) throw new Error(`setting ${key} has an invalid default: ${error}`);
  }
  return definitions;
}

export function parseSettingsPatch<D extends SettingDefinitions>(definitions: D, input: unknown): FieldsResult<SettingsPatchOf<D>> {
  if (!isRecord(input)) return { ok: false, message: "Settings must be an object.", errors: {} };
  const errors: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    const definition = Object.hasOwn(definitions, key) ? definitions[key] : undefined;
    const error = definition ? settingValueError(definition, value) : `Unknown setting: ${key}.`;
    if (error) errors[key] = error;
  }
  return Object.keys(errors).length > 0 ? failFields(errors) : { ok: true, value: input as SettingsPatchOf<D> };
}

export const settingDefinitions = defineSettings({
  accentColor: {
    kind: "swatch",
    label: "Accent color",
    description: "Used for buttons, switches and focus rings.",
    swatches: [
      // White on a white page would read as a secondary button, so the light theme's "white" is its near-black ink.
      { value: "white", label: "White", color: { dark: "oklch(0.922 0 0)", light: "oklch(0.205 0 0)" } },
      { value: "blue", label: "Blue", color: { dark: "oklch(0.7 0.14 255)" } },
      { value: "purple", label: "Purple", color: { dark: "oklch(0.7 0.14 295)" } },
      { value: "pink", label: "Pink", color: { dark: "oklch(0.74 0.14 350)" } },
      { value: "red", label: "Red", color: { dark: "oklch(0.68 0.17 25)" } },
      { value: "orange", label: "Orange", color: { dark: "oklch(0.76 0.15 55)" } },
      { value: "green", label: "Green", color: { dark: "oklch(0.74 0.15 150)" } },
      { value: "teal", label: "Teal", color: { dark: "oklch(0.76 0.11 190)" } },
    ],
    default: "white",
  },
  reduceMotion: {
    kind: "select",
    label: "Reduce motion",
    options: [
      { value: "system", label: "System", description: "Follows your device's setting." },
      { value: "on", label: "On", description: "Animations are off." },
      { value: "off", label: "Off", description: "Animations play, even if your device asks for less." },
    ],
    default: "system",
  },
  stageGraceMinutes: {
    kind: "integer",
    label: "Merge quick Stage changes",
    description: "Changing the Stage again within this time replaces the last history entry. 0 turns it off.",
    unit: { one: "minute", other: "minutes" },
    min: 0,
    max: 60,
    default: 5,
  },
});

export type Settings = SettingsOf<typeof settingDefinitions>;
export type SettingsPatch = SettingsPatchOf<typeof settingDefinitions>;
export type SettingKey = keyof Settings & string;
