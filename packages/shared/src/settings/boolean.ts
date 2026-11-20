import { copy } from "../copy/index.js";
import type { SettingBase } from "./base.js";

export interface BooleanSetting extends SettingBase {
  kind: "boolean";
  default: boolean;
}

export function booleanError(definition: BooleanSetting, value: unknown): string | null {
  return typeof value === "boolean" ? null : copy.app.settings.mustBeOnOrOff(definition.label);
}
