import { copy } from "../copy/index.js";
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
  if (!isRecord(input)) return { ok: false, message: copy.app.settings.mustBeObject, errors: {} };
  const errors: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    const definition = Object.hasOwn(definitions, key) ? definitions[key] : undefined;
    const error = definition ? settingValueError(definition, value) : copy.app.settings.unknown(key);
    if (error) errors[key] = error;
  }
  return Object.keys(errors).length > 0 ? failFields(errors) : { ok: true, value: input as SettingsPatchOf<D> };
}

export const settingDefinitions = defineSettings({
  accentColor: {
    kind: "swatch",
    label: copy.app.settings.accentColor.label,
    description: copy.app.settings.accentColor.description,
    swatches: [
      // White on a white page would read as a secondary button, so the light theme's "white" is its near-black ink.
      { value: "white", label: copy.app.settings.accentColor.white, color: { dark: "oklch(0.922 0 0)", light: "oklch(0.205 0 0)" } },
      { value: "blue", label: copy.app.settings.accentColor.blue, color: { dark: "oklch(0.7 0.14 255)" } },
      { value: "purple", label: copy.app.settings.accentColor.purple, color: { dark: "oklch(0.7 0.14 295)" } },
      { value: "pink", label: copy.app.settings.accentColor.pink, color: { dark: "oklch(0.74 0.14 350)" } },
      { value: "red", label: copy.app.settings.accentColor.red, color: { dark: "oklch(0.68 0.17 25)" } },
      { value: "orange", label: copy.app.settings.accentColor.orange, color: { dark: "oklch(0.76 0.15 55)" } },
      { value: "green", label: copy.app.settings.accentColor.green, color: { dark: "oklch(0.74 0.15 150)" } },
      { value: "teal", label: copy.app.settings.accentColor.teal, color: { dark: "oklch(0.76 0.11 190)" } },
    ],
    default: "white",
  },
  reduceMotion: {
    kind: "select",
    label: copy.app.settings.reduceMotion.label,
    options: [
      { value: "system", label: copy.app.settings.reduceMotion.system, description: copy.app.settings.reduceMotion.systemDescription },
      { value: "on", label: copy.app.settings.reduceMotion.on, description: copy.app.settings.reduceMotion.onDescription },
      { value: "off", label: copy.app.settings.reduceMotion.off, description: copy.app.settings.reduceMotion.offDescription },
    ],
    default: "system",
  },
  stageGraceMinutes: {
    kind: "integer",
    label: copy.app.settings.stageGraceMinutes.label,
    description: copy.app.settings.stageGraceMinutes.description,
    unit: { one: "minute", other: "minutes" },
    min: 0,
    max: 60,
    default: 5,
  },
});

export type Settings = SettingsOf<typeof settingDefinitions>;
export type SettingsPatch = SettingsPatchOf<typeof settingDefinitions>;
export type SettingKey = keyof Settings & string;
