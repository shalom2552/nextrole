import { copy } from "../copy/index.js";
import { isWeekday } from "../fields/reminder.js";
import type { SettingBase } from "./base.js";

export interface WeekdaysSetting extends SettingBase {
  kind: "weekdays";
  default: readonly number[];
}

export function weekdaysError(definition: WeekdaysSetting, value: unknown): string | null {
  const valid = Array.isArray(value) && value.length > 0 && value.every(isWeekday) && new Set(value).size === value.length;
  return valid ? null : copy.app.settings.mustBeWeekdays(definition.label);
}
