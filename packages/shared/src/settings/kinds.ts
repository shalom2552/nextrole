import { type BooleanSetting, booleanError } from "./boolean.js";
import { type IntegerSetting, integerError } from "./integer.js";
import { type LeadSetting, leadError } from "./lead.js";
import { type SelectSetting, selectError } from "./select.js";
import { type SwatchSetting, swatchError } from "./swatch.js";
import { type TimeSetting, timeError } from "./time.js";
import { type WeekdaysSetting, weekdaysError } from "./weekdays.js";

export type { BooleanSetting } from "./boolean.js";
export type { IntegerSetting } from "./integer.js";
export type { LeadSetting } from "./lead.js";
export type { SelectOption, SelectSetting } from "./select.js";
export type { Swatch, SwatchSetting } from "./swatch.js";
export type { TimeSetting } from "./time.js";
export type { WeekdaysSetting } from "./weekdays.js";

export type SettingDefinition = IntegerSetting | LeadSetting | BooleanSetting | SelectSetting | SwatchSetting | TimeSetting | WeekdaysSetting;
export type SettingKind = SettingDefinition["kind"];
export type SettingOfKind<K extends SettingKind> = Extract<SettingDefinition, { kind: K }>;

export type SettingValue<D extends SettingDefinition> = D extends IntegerSetting | LeadSetting
  ? number
  : D extends BooleanSetting
    ? boolean
    : D extends TimeSetting
      ? string
      : D extends WeekdaysSetting
        ? readonly number[]
        : D extends { kind: "select"; options: readonly { value: infer V }[] }
          ? V
          : D extends { kind: "swatch"; swatches: readonly { value: infer V }[] }
            ? V
            : never;

const valueErrors: { [K in SettingKind]: (definition: SettingOfKind<K>, value: unknown) => string | null } = {
  integer: integerError,
  lead: leadError,
  boolean: booleanError,
  select: selectError,
  swatch: swatchError,
  time: timeError,
  weekdays: weekdaysError,
};

export function settingValueError(definition: SettingDefinition, value: unknown): string | null {
  return (valueErrors[definition.kind] as (definition: SettingDefinition, value: unknown) => string | null)(definition, value);
}
