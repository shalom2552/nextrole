import type { SettingBase } from "./base.js";

export interface BooleanSetting extends SettingBase {
  kind: "boolean";
  default: boolean;
}

export function booleanError(definition: BooleanSetting, value: unknown): string | null {
  return typeof value === "boolean" ? null : `${definition.label} must be on or off.`;
}
