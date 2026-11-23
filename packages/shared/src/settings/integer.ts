import { copy, type Forms } from "../copy/index.js";
import type { SettingBase } from "./base.js";

export interface IntegerSetting extends SettingBase {
  kind: "integer";
  unit?: Forms;
  min: number;
  max: number;
  default: number;
}

export function integerError(definition: IntegerSetting, value: unknown): string | null {
  const valid = typeof value === "number" && Number.isInteger(value) && value >= definition.min && value <= definition.max;
  return valid ? null : copy.app.settings.wholeNumber(definition.label, definition.min, definition.max);
}
