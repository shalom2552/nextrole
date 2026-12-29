import { copy } from "../copy/index.js";
import { leadMax } from "../lead.js";
import type { SettingBase } from "./base.js";

export interface LeadSetting extends SettingBase {
  kind: "lead";
  default: number;
}

export function leadError(definition: LeadSetting, value: unknown): string | null {
  const valid = typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= leadMax;
  return valid ? null : copy.app.settings.wholeNumber(definition.label, 0, leadMax);
}
