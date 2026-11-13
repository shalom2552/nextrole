import { type OptionListColorKey, optionListColorKey, optionLists } from "../option-lists/registry.js";
import type { BooleanSetting } from "./boolean.js";
import { type SettingDefinition, type SettingValue, settingValueError } from "./kinds.js";

export type SettingDefinitions = Readonly<Record<string, SettingDefinition>>;

export type SettingsOf<D extends SettingDefinitions> = { [K in keyof D]: SettingValue<D[K]> };

export type SettingsPatchOf<D extends SettingDefinitions> = Partial<SettingsOf<D>>;

export type SettingsPatchResult<D extends SettingDefinitions> =
  | { ok: true; value: SettingsPatchOf<D> }
  | { ok: false; message: string; errors: Partial<Record<string, string>> };

export function defineSettings<const D extends SettingDefinitions>(definitions: D): D {
  for (const [key, definition] of Object.entries(definitions)) {
    const error = settingValueError(definition, definition.default);
    if (error) throw new Error(`setting ${key} has an invalid default: ${error}`);
  }
  return definitions;
}

export function parseSettingsPatch<D extends SettingDefinitions>(definitions: D, input: unknown): SettingsPatchResult<D> {
  if (typeof input !== "object" || input === null || Array.isArray(input)) {
    return { ok: false, message: "Settings must be an object.", errors: {} };
  }
  const errors: Record<string, string> = {};
  for (const [key, value] of Object.entries(input)) {
    const definition = Object.hasOwn(definitions, key) ? definitions[key] : undefined;
    const error = definition ? settingValueError(definition, value) : `Unknown setting: ${key}.`;
    if (error) errors[key] = error;
  }
  const messages = Object.values(errors);
  if (messages.length > 0) return { ok: false, message: messages.join(" "), errors };
  return { ok: true, value: input as SettingsPatchOf<D> };
}

// Whether each Palette-colored list shows its colors. Set from the list's card, so not on the Settings page.
export const optionListColorSettings = Object.fromEntries(
  optionLists
    .filter((list) => list.color === "palette")
    .map((list) => [optionListColorKey(list.slug), { kind: "boolean", label: `${list.title} color`, default: false }]),
) as { readonly [K in OptionListColorKey]: BooleanSetting };

export const settingDefinitions = defineSettings({
  ...optionListColorSettings,
  accentColor: {
    kind: "swatch",
    label: "Accent color",
    swatches: [
      { value: "white", label: "White", color: { dark: "oklch(0.922 0 0)" } },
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
  journalRetentionDays: {
    kind: "integer",
    label: "Keep undo history",
    description: "Changes older than this can no longer be undone.",
    unit: { one: "day", other: "days" },
    min: 1,
    max: 3650,
    default: 30,
  },
});

export type Settings = SettingsOf<typeof settingDefinitions>;
export type SettingsPatch = SettingsPatchOf<typeof settingDefinitions>;
export type SettingKey = keyof Settings & string;
