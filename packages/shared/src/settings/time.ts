import { copy } from "../copy/index.js";
import type { SettingBase } from "./base.js";

export interface TimeSetting extends SettingBase {
  kind: "time";
  default: string;
}

const clockTime = /^([01]\d|2[0-3]):[0-5]\d$/;

export function timeError(definition: TimeSetting, value: unknown): string | null {
  return typeof value === "string" && clockTime.test(value) ? null : copy.app.settings.mustBeTime(definition.label);
}
