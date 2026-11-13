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
  return valid ? null : `${definition.label} must be a whole number from ${definition.min} to ${definition.max}.`;
}
