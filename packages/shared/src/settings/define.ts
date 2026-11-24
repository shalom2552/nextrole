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
