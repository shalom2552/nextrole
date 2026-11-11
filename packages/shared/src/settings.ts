export interface IntegerSetting {
  kind: "integer";
  label: string;
  unit?: string;
  min: number;
  max: number;
  default: number;
}

export type SettingDefinition = IntegerSetting;

export type SettingDefinitions = Readonly<Record<string, SettingDefinition>>;

interface SettingValueByKind {
  integer: number;
}

export type SettingsOf<D extends SettingDefinitions> = { [K in keyof D]: SettingValueByKind[D[K]["kind"]] };

export type SettingsPatchOf<D extends SettingDefinitions> = Partial<SettingsOf<D>>;

export type SettingsPatchResult<D extends SettingDefinitions> =
  | { ok: true; value: SettingsPatchOf<D> }
  | { ok: false; message: string };

export function defineSettings<const D extends SettingDefinitions>(definitions: D): D {
  return definitions;
}

function valueError(definition: SettingDefinition, value: unknown): string | null {
  const valid = Number.isInteger(value) && Number(value) >= definition.min && Number(value) <= definition.max;
  return valid ? null : `${definition.label} must be a whole number from ${definition.min} to ${definition.max}.`;
}

export function parseSettingsPatch<D extends SettingDefinitions>(definitions: D, input: unknown): SettingsPatchResult<D> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, message: "Settings must be an object." };
  }
  for (const [key, value] of Object.entries(input)) {
    const definition = Object.hasOwn(definitions, key) ? definitions[key] : undefined;
    if (!definition) return { ok: false, message: `Unknown setting: ${key}.` };
    const error = valueError(definition, value);
    if (error) return { ok: false, message: error };
  }
  return { ok: true, value: input as SettingsPatchOf<D> };
}

export const settingDefinitions = defineSettings({});

export type Settings = SettingsOf<typeof settingDefinitions>;
export type SettingKey = keyof Settings & string;
