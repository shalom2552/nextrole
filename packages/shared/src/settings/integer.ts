import { copy } from "../copy/index.js";
import type { SettingBase } from "./base.js";

export interface IntegerSetting extends SettingBase {
  kind: "integer";
  unit?: { one: string; other: string };
  min: number;
  max: number;
  default: number;
}

export function integerError(definition: IntegerSetting, value: unknown): string | null {
  const valid = typeof value === "number" && Number.isInteger(value) && value >= definition.min && value <= definition.max;
  return valid ? null : copy.app.settings.wholeNumber(definition.min, definition.max);
}
